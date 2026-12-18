import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { getGuestById } from './src/data/guests.ts';
import type {
  CustomGuestDraft,
  GuestProfile,
  GuestResearchSource,
  InterviewMessage,
  SlangMode,
  StudioDirectionSettings,
  TtsVoice,
} from './src/types/talkshow.ts';
import {
  HOST_VOICE,
  HOST_VOICE_STYLE,
  buildGuestSystemInstruction,
  normalizePodcastTurns,
  sanitizeCustomGuestPayload,
  validateQuestion,
} from './src/utils/talkshow.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const VALID_TTS_VOICES = new Set<TtsVoice>(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function isRetryableError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /429|500|502|503|504|UNAVAILABLE|DEADLINE_EXCEEDED|ECONNRESET|ETIMEDOUT|fetch failed|overloaded/i.test(
    raw
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts || !isRetryableError(err)) {
        throw err;
      }
      const delayMs = 700 * 2 ** (attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message:
        'A chave da API Gemini não está configurada ou é inválida. Verifique o painel Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        'Limite temporário de requisições atingido. Aguarde alguns instantes e tente novamente.',
    };
  }
  return {
    status: 500,
    message: 'Não foi possível conectar ao estúdio agora. Tente novamente em instantes.',
  };
}

function normalizeSlangMode(value: unknown): SlangMode {
  if (value === 'nerd' || value === 'polemica' || value === 'popular') {
    return value;
  }
  return 'popular';
}

function resolveGuest(guestId?: unknown, customGuest?: unknown): GuestProfile | undefined {
  if (typeof guestId === 'string') {
    const builtIn = getGuestById(guestId);
    if (builtIn) return builtIn;
  }
  return sanitizeCustomGuestPayload(customGuest);
}

function sanitizeDirection(raw: unknown): Partial<StudioDirectionSettings> {
  if (!raw || typeof raw !== 'object') return { strictEraAccuracy: true };
  const obj = raw as Partial<StudioDirectionSettings>;
  return {
    negativePrompt:
      typeof obj.negativePrompt === 'string' ? obj.negativePrompt.trim().slice(0, 700) : '',
    hostPersona:
      typeof obj.hostPersona === 'string' ? obj.hostPersona.trim().slice(0, 420) : '',
    strictEraAccuracy: obj.strictEraAccuracy !== false,
  };
}

const WIKI_USER_AGENT = 'NoSofaDaHistoria/1.0 (https://aistudio.google.com; educational talkshow app)';
const ALLOWED_PROXY_IMAGE_HOSTS = new Set(['upload.wikimedia.org']);
const NON_PORTRAIT_IMAGE_PATTERN =
  /(flag_of_|coat_of_arms|disambig|question_book|commons-logo|wiki_letter|ambox|padlock|edit-clear|stub|symbol_question|map_of_|location_map)/i;

interface WikipediaCandidateLookup {
  title?: string;
  extract?: string;
  pageUrl?: string;
  portraitUrl?: string;
}

interface WikiSearchPage {
  index?: number;
  title?: string;
  extract?: string;
  fullurl?: string;
  thumbnail?: {
    source?: string;
    width?: number;
    height?: number;
  };
}

function isUsablePortraitUrl(url?: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !ALLOWED_PROXY_IMAGE_HOSTS.has(parsed.hostname)) {
      return false;
    }
    if (NON_PORTRAIT_IMAGE_PATTERN.test(parsed.pathname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function queryWikipediaLang(
  lang: 'pt' | 'en',
  query: string
): Promise<WikipediaCandidateLookup> {
  const endpoint =
    `https://${lang}.wikipedia.org/w/api.php?` +
    new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: '4',
      prop: 'pageimages|extracts|info',
      piprop: 'thumbnail',
      pithumbsize: '640',
      exintro: '1',
      explaintext: '1',
      exchars: '900',
      inprop: 'url',
      format: 'json',
      origin: '*',
    }).toString();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const response = await fetch(endpoint, {
      headers: {
        'User-Agent': WIKI_USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!response.ok) return {};
    const json = (await response.json()) as {
      query?: { pages?: Record<string, WikiSearchPage> };
    };
    const pages = Object.values(json.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );
    if (pages.length === 0) return {};

    const primary = pages[0];
    const withPhoto =
      pages.find((p) => isUsablePortraitUrl(p.thumbnail?.source)) ?? primary;
    const rawThumb = isUsablePortraitUrl(withPhoto.thumbnail?.source)
      ? withPhoto.thumbnail?.source
      : undefined;

    return {
      title: primary.title,
      extract: primary.extract?.trim(),
      pageUrl: primary.fullurl,
      portraitUrl: rawThumb
        ? `/api/image-proxy?url=${encodeURIComponent(rawThumb)}`
        : undefined,
    };
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

async function lookupWikipediaCandidate(name: string): Promise<WikipediaCandidateLookup> {
  const ptResult = await queryWikipediaLang('pt', name);
  if (ptResult.portraitUrl && ptResult.extract) {
    return ptResult;
  }

  const enResult = await queryWikipediaLang('en', name);
  return {
    title: ptResult.title || enResult.title,
    extract: ptResult.extract || enResult.extract,
    pageUrl: ptResult.pageUrl || enResult.pageUrl,
    portraitUrl: ptResult.portraitUrl || enResult.portraitUrl,
  };
}

async function researchCandidateOnWeb(
  name: string,
  notes: string
): Promise<{ brief: string; sources: GuestResearchSource[] }> {
  const timeoutPromise = new Promise<{ brief: string; sources: GuestResearchSource[] }>((resolve) =>
    setTimeout(() => resolve({ brief: '', sources: [] }), 6500)
  );

  const searchPromise = (async () => {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `Pesquise rapidamente em Português do Brasil fatos reais sobre "${name}"${notes ? ` (${notes})` : ''}: quem é/foi, período de vida, origem, feitos marcantes, polêmicas reais e temperamento.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const sourcesByUrl = new Map<string, GuestResearchSource>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !sourcesByUrl.has(ann.url)) {
                  sourcesByUrl.set(ann.url, {
                    title: (ann.title || new URL(ann.url).hostname).slice(0, 80),
                    url: ann.url,
                  });
                }
              }
            }
          }
        }
      }

      return {
        brief: (interaction.output_text ?? '').trim().slice(0, 1100),
        sources: Array.from(sourcesByUrl.values()).slice(0, 3),
      };
    } catch {
      return { brief: '', sources: [] };
    }
  })();

  return Promise.race([searchPromise, timeoutPromise]);
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // SSRF-safe image proxy strictly restricted to Wikimedia Commons portraits so
  // browser <img> and HTML5 <canvas> video export never face CORS tainting
  app.get('/api/image-proxy', async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      if (!isUsablePortraitUrl(rawUrl)) {
        res.status(400).send('Invalid portrait URL.');
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(rawUrl, {
          headers: {
            'User-Agent': WIKI_USER_AGENT,
            Accept: 'image/*',
          },
          signal: controller.signal,
        });

        if (!upstream.ok) {
          res.status(502).send('Could not load portrait image.');
          return;
        }

        const contentType = upstream.headers.get('content-type') || 'image/jpeg';
        if (!contentType.toLowerCase().startsWith('image/')) {
          res.status(415).send('Unsupported content type.');
          return;
        }

        const buffer = Buffer.from(await upstream.arrayBuffer());
        if (buffer.byteLength === 0 || buffer.byteLength > 5 * 1024 * 1024) {
          res.status(413).send('Portrait image size out of bounds.');
          return;
        }

        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(buffer);
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      res.status(502).send('Portrait proxy failed.');
    }
  });

  // Streaming talk show interview endpoint
  app.post('/api/interview', async (req, res) => {
    let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
    try {
      const {
        guestId,
        guest: customGuest,
        messages,
        slangMode,
        direction: rawDirection,
        correctionNote,
      } = req.body as {
        guestId?: string;
        guest?: unknown;
        messages?: InterviewMessage[];
        slangMode?: SlangMode;
        direction?: unknown;
        correctionNote?: string;
      };

      const guest = resolveGuest(guestId, customGuest);
      if (!guest) {
        res.status(400).json({ error: 'Convidado não encontrado no camarim.' });
        return;
      }

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Envie ao menos uma pergunta para o palco.' });
        return;
      }

      const lastHostMsg = [...messages].reverse().find((m) => m.role === 'host');
      if (!lastHostMsg) {
        res.status(400).json({ error: 'Nenhuma pergunta do apresentador encontrada.' });
        return;
      }

      const validation = validateQuestion(lastHostMsg.text);
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'A chave GEMINI_API_KEY não está configurada no servidor. Verifique o painel Settings > Secrets.',
        });
        return;
      }

      const safeMode = normalizeSlangMode(slangMode);
      const direction = sanitizeDirection(rawDirection);
      const systemInstruction = buildGuestSystemInstruction(guest, safeMode, direction);

      const recentMessages = messages.slice(-14);
      const transcript = recentMessages
        .map((m) =>
          m.role === 'host'
            ? `APRESENTADOR: ${m.text.trim()}`
            : `${guest.name.toUpperCase()}: ${m.text.trim()}`
        )
        .join('\n\n');

      const safeCorrection =
        typeof correctionNote === 'string' && correctionNote.trim()
          ? `\n\nCORREÇÃO IMEDIATA DA DIREÇÃO PARA ESTA RESPOSTA (OBEDEÇA À RISCA): ${correctionNote.trim().slice(0, 400)}`
          : '';

      const promptInput = `Transcrição da entrevista ao vivo até este momento:\n\n${transcript}${safeCorrection}\n\nResponda agora como ${guest.name} à última fala do APRESENTADOR. Comece OBRIGATORIAMENTE com [PLATEIA: ...] na linha 1 e [EMOCAO: ...] na linha 2 (ex: irritado e enérgico, emocionado e triste, eufórico e feliz, indignado e firme). Fale com ritmo ágil, energia viva e emoção real (nada sonolento ou burocrático), respeitando o vocabulário da sua época e o prompt negativo. Escreva EXCLUSIVAMENTE em português brasileiro natural usando apenas o alfabeto latino (jamais insira caracteres estrangeiros, japoneses, chineses ou símbolos estranhos).`;

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      keepaliveTimer = setInterval(() => {
        if (!res.writableEnded) {
          res.write(': keepalive\n\n');
        }
      }, 8000);

      const stream = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: promptInput,
          system_instruction: systemInstruction,
          generation_config: { temperature: 0.85 },
          stream: true,
          store: false,
        })
      );

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`);
        }
      }

      if (keepaliveTimer) clearInterval(keepaliveTimer);
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    } catch (err) {
      if (keepaliveTimer) clearInterval(keepaliveTimer);
      console.error('[api/interview error]', err);
      const formatted = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(formatted.status).json({ error: formatted.message });
      } else {
        res.write(`data: ${JSON.stringify({ type: 'error', message: formatted.message })}\n\n`);
        res.end();
      }
    }
  });

  // Transcribe user's microphone recording in Brazilian Portuguese
  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 32) {
        res.status(400).json({ error: 'Áudio do microfone vazio ou inválido.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY não configurada.' });
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && /^audio\/[a-z0-9.+-]+/i.test(mimeType)
          ? mimeType.split(';')[0].trim()
          : 'audio/webm';

      const interaction = await withRetry(() =>
        audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: safeMime,
            },
            {
              type: 'text',
              text: 'Transcreva fielmente em Português do Brasil o que foi falado pelo apresentador no microfone, mantendo o tom natural e as gírias. Retorne APENAS o texto transcrito, sem comentários ou aspas.',
            },
          ],
          store: false,
        })
      );

      const transcript = (interaction.output_text ?? '').trim().replace(/^["“]|["”]$/g, '');
      if (!transcript) {
        res.status(422).json({
          error: 'Não foi possível entender o áudio. Fale mais perto do microfone e tente de novo.',
        });
        return;
      }

      res.json({ transcript });
    } catch (err) {
      console.error('[api/transcribe error]', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate an automatic full podcast episode (alternating Host slang questions + Guest answers)
  app.post('/api/podcast/generate', async (req, res) => {
    try {
      const {
        guestId,
        guest: customGuest,
        topic,
        slangMode,
        rounds,
        direction: rawDirection,
      } = req.body as {
        guestId?: string;
        guest?: unknown;
        topic?: string;
        slangMode?: SlangMode;
        rounds?: number;
        direction?: unknown;
      };

      const guest = resolveGuest(guestId, customGuest);
      if (!guest) {
        res.status(400).json({ error: 'Convidado inválido para o podcast.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY não configurada.' });
        return;
      }

      const safeRounds = Math.min(4, Math.max(2, Math.round(Number(rounds) || 3)));
      const safeMode = normalizeSlangMode(slangMode);
      const direction = sanitizeDirection(rawDirection);
      const customTopic = typeof topic === 'string' && topic.trim() ? topic.trim().slice(0, 220) : '';

      const hostTone =
        safeMode === 'nerd'
          ? 'apresentador brasileiro estilo nerdão raiz cheio de gírias populares atuais ("aí mano", "tá ligado", "bugar a mente", "algoritmo", "IA") e curioso sem filtro'
          : safeMode === 'polemica'
            ? 'apresentador brasileiro corajoso de talk show investigativo ("papo reto sem fugir", "tocar na ferida", "manda a real") que faz as perguntas quentes que ninguém teve coragem de fazer'
            : 'apresentador brasileiro popular, bem-humorado e direto ao ponto ("aí mano", "saca só", "papo reto", "bicho")';

      const hostPersonaNote = direction.hostPersona
        ? `\nPERFIL DO ENTREVISTADOR: ${direction.hostPersona}`
        : '';

      const eraClause =
        direction.strictEraAccuracy !== false
          ? `\nFIDELIDADE À ÉPOCA (${guest.era}): O convidado ${guest.name} NUNCA deve usar jargões modernos (como "algoritmo", "engajamento", "hate", "fake news", "cancelamento") como se fossem da época dele — só o apresentador fala assim; o convidado traduz tudo para o vocabulário e as metáforas da sua própria época!`
          : '';

      const negativeClause = direction.negativePrompt
        ? `\nPROMPT NEGATIVO DA DIREÇÃO (PROIBIDO VIOLÁ-LO): ${direction.negativePrompt}`
        : '';

      const darkClause = guest.isDarkFigure
        ? ' DIRETRIZ EDITORIAL CRÍTICA OBRIGATÓRIA: Como este convidado é uma figura autoritária histórica, NÃO fuja das perguntas difíceis — responda diretamente usando fatos históricos documentados, contradições pessoais e a mecânica do poder/propaganda. NUNCA inclua discurso de ódio, xingamentos racistas/antissemitas, violência sexual explícita, apologia à violência ou negação de crimes históricos.'
        : '';

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `Crie um episódio completo de podcast/talk show em áudio chamado "Entrevista com ${guest.name}" no programa "No Sofá da História".
Convidado: ${guest.name} (${guest.title}, ${guest.era}, ${guest.origin}).
Tema principal: ${customTopic || guest.mainTheme}.
Estilo do convidado: ${guest.personaDirective}${hostPersonaNote}${eraClause}${negativeClause}

ESTRUTURA EXATA:
- Gere ${safeRounds} rodadas completas (total de ${safeRounds * 2} falas alternadas: host, guest, host, guest...).
- Cada fala do "host" (Apresentador): 1 a 2 frases curtas, quentes e impossíveis de ignorar em português brasileiro popular de ${hostTone}, fazendo perguntas diretas que tocam na ferida sobre segredos históricos, contradições e o choque com o mundo atual.
- Cada fala do "guest" (${guest.name}): 2 a 3 frases diretas, ZERO evasivas, ritmo vivo e ágil (entre 45 e 80 palavras), com EMOÇÃO REAL (raiva/indignação, tristeza/dor, felicidade/euforia ou ironia afiada conforme o momento), pensadas para serem OUVIDAS EM ÁUDIO com energia de talk show.
- Inclua também um "audienceCue" curto (ex: "risos na plateia", "silêncio tenso no estúdio", "aplausos") e uma "emotion" curta para direção vocal (ex: "indignado e acelerado", "eufórico e rindo", "emocionado e melancólico", "irritado e firme") nas falas.
- NÃO coloque colchetes [PLATEIA: ...] ou [EMOCAO: ...] dentro do texto das falas — escreva apenas texto limpo, dinâmico e vibrante de ouvir em voz alta.${darkClause}`,
          system_instruction:
            'Você é roteirista premiado de podcast e talk show brasileiro. Escreva diálogos elétricos, rápidos e cheios de emoção humana (raiva, tristeza, alegria, ironia) para escuta em áudio no celular, com contraste vibrante entre o apresentador popular cheio de gírias e a mente brilhante do convidado histórico.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                episodeTitle: {
                  type: 'string',
                  description: 'Título curto e chamativo para postar o episódio (ex: Entrevista com Cleópatra: Marketing no TikTok).',
                },
                turns: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      role: {
                        type: 'string',
                        enum: ['host', 'guest'],
                      },
                      text: {
                        type: 'string',
                      },
                      audienceCue: {
                        type: 'string',
                      },
                      emotion: {
                        type: 'string',
                        description: 'Emoção vocal curta para a atuação em áudio (ex: irritado e enérgico, emocionado e triste, eufórico e feliz).',
                      },
                    },
                    required: ['role', 'text'],
                  },
                },
              },
              required: ['episodeTitle', 'turns'],
            },
          },
          store: false,
        })
      );

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw) as { episodeTitle?: string; turns?: unknown };
      const turns = normalizePodcastTurns(parsed.turns, guest);

      if (turns.length < 2) {
        res.status(502).json({
          error: 'Não foi possível montar o roteiro do podcast agora. Tente novamente.',
        });
        return;
      }

      const episodeTitle =
        typeof parsed.episodeTitle === 'string' && parsed.episodeTitle.trim()
          ? parsed.episodeTitle.trim().slice(0, 110)
          : `Entrevista com ${guest.name}`;

      res.json({ episodeTitle, turns });
    } catch (err) {
      console.error('[api/podcast/generate error]', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Research any candidate (Wikipedia + Google Search grounding + auto portrait photo)
  app.post('/api/guests/draft', async (req, res) => {
    try {
      const { name, customNotes } = req.body as { name?: string; customNotes?: string };
      const cleanName = typeof name === 'string' ? name.trim() : '';
      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Digite o nome da personalidade antes de pesquisar.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY não configurada.' });
        return;
      }

      const cleanNotes =
        typeof customNotes === 'string' && customNotes.trim()
          ? customNotes.trim().slice(0, 260)
          : '';

      // Run Wikipedia portrait/bio lookup and Google Search research in parallel
      const [wiki, webResearch] = await Promise.all([
        lookupWikipediaCandidate(cleanName),
        researchCandidateOnWeb(cleanName, cleanNotes),
      ]);

      const researchSources: GuestResearchSource[] = [];
      if (wiki.pageUrl) {
        researchSources.push({
          title: `Wikipédia · ${wiki.title || cleanName}`.slice(0, 80),
          url: wiki.pageUrl,
        });
      }
      for (const src of webResearch.sources) {
        if (!researchSources.some((existing) => existing.url === src.url)) {
          researchSources.push(src);
        }
      }

      const researchContext = [
        wiki.extract ? `RESUMO DA WIKIPÉDIA (${wiki.title || cleanName}):\n${wiki.extract}` : '',
        webResearch.brief ? `PESQUISA NA WEB (GOOGLE SEARCH):\n${webResearch.brief}` : '',
        cleanNotes ? `OBSERVAÇÕES DO USUÁRIO: ${cleanNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `Crie uma ficha completa de convidado para o talk show brasileiro "No Sofá da História" sobre: "${cleanName}".
${researchContext ? `\nDADOS PESQUISADOS (USE COMO BASE FACTUAL PRECISA):\n${researchContext}\n` : ''}
Retorne os campos preenchidos em Português do Brasil rico, preciso, atualizado e envolvente.
Escolha a voz de síntese ("ttsVoice") mais adequada ao perfil:
- "Charon": voz masculina grave e sábia
- "Puck": voz masculina viva e carismática
- "Fenrir": voz masculina imponente e dramática
- "Kore": voz feminina régia e incisiva
- "Zephyr": voz feminina serena e acolhedora
Se a personalidade for figura autoritária, ditador ou controversa ligada a crimes históricos, marque "isDarkFigure": true, categoria "sombrio" e adicione "editorialNote" crítica educativa.`,
          system_instruction:
            'Você é pesquisador e produtor editorial de um talk show brasileiro. Crie fichas factuais, envolventes e com 3 perguntas iniciais diretas em linguagem popular brasileira que toquem em temas reais e curiosidades marcantes dessa personalidade.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                title: { type: 'string' },
                era: { type: 'string' },
                origin: { type: 'string' },
                category: {
                  type: 'string',
                  enum: ['genios', 'realeza', 'artes', 'brasil_fe', 'sombrio'],
                },
                summary: { type: 'string' },
                mainTheme: { type: 'string' },
                intellectualStyle: { type: 'string' },
                personaDirective: { type: 'string' },
                openingLine: { type: 'string' },
                openingAudienceCue: { type: 'string' },
                starterQuestions: {
                  type: 'array',
                  items: { type: 'string' },
                },
                ttsVoice: {
                  type: 'string',
                  enum: ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'],
                },
                ttsStyle: { type: 'string' },
                isDarkFigure: { type: 'boolean' },
                editorialNote: { type: 'string' },
              },
              required: [
                'name',
                'title',
                'era',
                'origin',
                'category',
                'summary',
                'mainTheme',
                'intellectualStyle',
                'personaDirective',
                'openingLine',
                'openingAudienceCue',
                'starterQuestions',
                'ttsVoice',
                'ttsStyle',
              ],
            },
          },
          store: false,
        })
      );

      const raw = interaction.output_text?.trim() || '{}';
      const draft = JSON.parse(raw) as Partial<CustomGuestDraft>;

      res.json({
        draft: {
          ...draft,
          portraitUrl: wiki.portraitUrl,
          researchSources: researchSources.slice(0, 4),
        },
        photoFound: Boolean(wiki.portraitUrl),
        researchSources: researchSources.slice(0, 4),
      });
    } catch (err) {
      console.error('[api/guests/draft error]', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Research & generate 1 smart, ready-to-edit question from an optional topic & interviewer style
  app.post('/api/generate-question', async (req, res) => {
    try {
      const {
        guestId,
        guest: customGuest,
        topic,
        slangMode,
        direction: rawDirection,
        recentMessages,
        avoidQuestions,
      } = req.body as {
        guestId?: string;
        guest?: unknown;
        topic?: string;
        slangMode?: SlangMode;
        direction?: unknown;
        recentMessages?: InterviewMessage[];
        avoidQuestions?: string[];
      };

      const guest = resolveGuest(guestId, customGuest);
      if (!guest) {
        res.status(400).json({ error: 'Convidado inválido para gerar pergunta.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY não configurada.' });
        return;
      }

      const mode = normalizeSlangMode(slangMode);
      const direction = sanitizeDirection(rawDirection);
      const cleanTopic = typeof topic === 'string' && topic.trim() ? topic.trim().slice(0, 220) : '';

      const modeGuide =
        mode === 'nerd'
          ? 'Estilo "Nerdão Raiz": use gíria popular brasileira misturada com tecnologia, IA, ciência e cultura geek ("aí mano", "tá ligado", "bugar a mente", "saca só").'
          : mode === 'polemica'
            ? 'Estilo "Tocar na Ferida": faça uma pergunta QUENTE, CORAJOSA e IMPOSSÍVEL DE DRIBLAR que ninguém tinha coragem de fazer — expondo contradições históricas reais, bastidores polêmicos ou hipocrisias sem discurso de ódio.'
            : 'Estilo "Papinho Popular": conversa solta e curiosa em português bem popular brasileiro ("aí mano", "papo reto", "manda a real", "saca só"), direto ao ponto e muito envolvente.';

      const hostPersonaNote = direction.hostPersona
        ? `Personalidade do apresentador: ${direction.hostPersona}.`
        : '';

      const recentContext = Array.isArray(recentMessages)
        ? recentMessages
            .slice(-4)
            .map((m) => `${m.role === 'host' ? 'Apresentador' : guest.shortName}: ${m.text.slice(0, 180)}`)
            .join('\n')
        : '';

      const avoidList = Array.isArray(avoidQuestions)
        ? avoidQuestions.slice(-6).join(' | ')
        : '';

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `Você é o pesquisador e apresentador do talk show "No Sofá da História" entrevistando ${guest.name} (${guest.title}, ${guest.era}, ${guest.origin}).
Biografia: ${guest.summary}
Tema da edição: ${guest.mainTheme}
${cleanTopic ? `ASSUNTO QUE O USUÁRIO PEDIU PARA EXPLORAR: "${cleanTopic}"` : 'O usuário não digitou um assunto específico: escolha um fato histórico REAL, fascinante e pouco óbvio da vida desse convidado (ou uma contradição marcante) e conecte com o presente.'}
${recentContext ? `Últimas falas da entrevista:\n${recentContext}` : ''}
${avoidList ? `NÃO repita nenhuma destas perguntas já feitas ou rascunhadas: ${avoidList}` : ''}

TAREFA:
1. "Estude" um detalhe histórico real, concreto e instigante sobre ${guest.name} relacionado ao assunto.
2. Crie UMA única pergunta de apresentador (1 a 2 frases, máximo 220 caracteres), super natural em Português do Brasil, para o usuário revisar, editar ou mandar no ar.
3. Escreva também um "angle" curtíssimo (máximo 90 caracteres) resumindo o gancho histórico pesquisado.`,
          system_instruction: `Você cria perguntas brilhantes de talk show brasileiro que prendem a audiência. ${modeGuide} ${hostPersonaNote}${guest.isDarkFigure ? ' Para figuras autoritárias históricas, faça perguntas jornalísticas incisivas e baseadas em fatos históricos reais sobre contradições, fanatismo e crimes do regime — nunca discurso de ódio ou apologia.' : ''}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                question: {
                  type: 'string',
                  description: 'A pergunta pronta do apresentador em 1 ou 2 frases.',
                },
                angle: {
                  type: 'string',
                  description: 'Resumo curtíssimo do gancho histórico pesquisado.',
                },
              },
              required: ['question', 'angle'],
            },
          },
          store: false,
        })
      );

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw) as { question?: string; angle?: string };
      const question = (parsed.question ?? '').trim().replace(/^["“]|["”]$/g, '');
      const angle = (parsed.angle ?? '').trim().slice(0, 120);

      if (!question) {
        res.status(502).json({ error: 'Não foi possível gerar a pergunta agora. Tente novamente.' });
        return;
      }

      res.json({ question, angle });
    } catch (err) {
      console.error('[api/generate-question error]', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Rewrite user's plain question into popular Brazilian nerd talk-show slang
  app.post('/api/slangify', async (req, res) => {
    try {
      const { text, slangMode, guestName, direction: rawDirection } = req.body as {
        text?: string;
        slangMode?: SlangMode;
        guestName?: string;
        direction?: unknown;
      };

      const validation = validateQuestion(text ?? '');
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY não configurada.' });
        return;
      }

      const mode = normalizeSlangMode(slangMode);
      const direction = sanitizeDirection(rawDirection);
      const hostPersonaNote = direction.hostPersona
        ? ` Perfil do apresentador: ${direction.hostPersona}.`
        : '';

      const toneGuide =
        mode === 'nerd'
          ? 'Use gírias brasileiras populares de nerd do mundo real ("aí mano", "tá ligado", "bugar a mente", "algoritmo", "papo reto") e deixe a pergunta mais afiada, curiosa e impossível de driblar.'
          : mode === 'polemica'
            ? 'Deixe a pergunta MUITO mais quente, corajosa e direta ("papo reto sem fugir", "tocar na ferida", "manda a real") — colocando o convidado contra a parede com contradições históricas reais, sem baixar o nível para xingamentos gratuitos ou discurso de ódio.'
            : 'Use gírias brasileiras bem populares e diretas ("aí mano", "saca só", "papo reto", "manda a real") deixando a pergunta mais quente, envolvente e sem rodeios.';

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `Melhore, esquente e reescreva esta pergunta para ${guestName || 'o convidado'} mantendo o assunto original, mas deixando-a muito mais impactante, direta e no estilo apresentador brasileiro popular que toca na ferida:\n"${text?.trim()}"`,
          system_instruction: `Você é redator-chefe de um talk show brasileiro elétrico e corajoso. ${toneGuide}${hostPersonaNote} Retorne APENAS a pergunta melhorada em 1 ou 2 frases curtas e certeiras, sem aspas extras, sem explicações e sem discurso de ódio.`,
          store: false,
        })
      );

      const rewritten = interaction.output_text?.trim().replace(/^["“]|["”]$/g, '') || text?.trim();
      res.json({ rewritten });
    } catch (err) {
      console.error('[api/slangify error]', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate 3 fresh modern-topic questions in Brazilian popular nerd slang
  app.post('/api/suggest-questions', async (req, res) => {
    try {
      const { guestId, guest: customGuest, slangMode, askedQuestions, direction: rawDirection } =
        req.body as {
          guestId?: string;
          guest?: unknown;
          slangMode?: SlangMode;
          askedQuestions?: string[];
          direction?: unknown;
        };

      const guest = resolveGuest(guestId, customGuest);
      if (!guest) {
        res.status(400).json({ error: 'Convidado inválido.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY não configurada.' });
        return;
      }

      const mode = normalizeSlangMode(slangMode);
      const direction = sanitizeDirection(rawDirection);
      const hostPersonaNote = direction.hostPersona
        ? ` Perfil do apresentador: ${direction.hostPersona}.`
        : '';
      const alreadyAsked = Array.isArray(askedQuestions)
        ? askedQuestions.slice(-6).join(' | ')
        : '';

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `Crie 3 perguntas inéditas, QUENTES e CORAJOSAS de talk show para ${guest.name} (${guest.title}, ${guest.era}) que toquem na ferida — misturando segredos históricos reais da época dele, contradições pessoais e o choque com temas atuais. Tema principal: ${guest.mainTheme}. Modo de linguagem: ${mode}. Evite repetir: ${alreadyAsked || 'nenhuma ainda'}.`,
          system_instruction: `Você é roteirista de um talk show brasileiro audacioso e popular.${hostPersonaNote} Escreva perguntas curtas (máximo 170 caracteres cada), cheias de gíria popular brasileira natural ("Aí mano", "Papo reto sem fugir", "Manda a real", "Saca só"), fazendo as perguntas que o público sempre quis fazer e ninguém tinha coragem.${guest.isDarkFigure ? ' Para figuras autoritárias históricas, faça perguntas jornalísticas duras e diretas sobre contradições pessoais, raízes históricas do fanatismo, propaganda e crimes do regime — sem apologia ou discurso de ódio.' : ''}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                questions: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Exatamente 3 perguntas curtas em gíria popular brasileira.',
                },
              },
              required: ['questions'],
            },
          },
          store: false,
        })
      );

      const raw = interaction.output_text?.trim() || '{"questions":[]}';
      const parsed = JSON.parse(raw) as { questions?: string[] };
      const questions = Array.isArray(parsed.questions)
        ? parsed.questions.filter((q) => typeof q === 'string' && q.trim().length > 5).slice(0, 3)
        : [];

      res.json({ questions });
    } catch (err) {
      console.error('[api/suggest-questions error]', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Expressive Text-to-speech endpoint using gemini-3.8-flash-tts (with lite fallback) on v1beta audioAi
  // Delivers brisk, dynamic talk-show pacing and vivid emotional acting (anger, joy, sadness, irony)
  app.post('/api/tts', async (req, res) => {
    try {
      const {
        text,
        guestId,
        guest: customGuest,
        speakerRole,
        voiceOverride,
        styleOverride,
        emotion,
      } = req.body as {
        text?: string;
        guestId?: string;
        guest?: unknown;
        speakerRole?: 'host' | 'guest';
        voiceOverride?: TtsVoice;
        styleOverride?: string;
        emotion?: string;
      };

      const trimmed = (text ?? '').trim();
      if (!trimmed) {
        res.status(400).json({ error: 'Texto vazio para locução.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY não configurada.' });
        return;
      }

      const guest = resolveGuest(guestId, customGuest);
      let voice: TtsVoice = HOST_VOICE;
      let baseStyle = HOST_VOICE_STYLE;

      if (voiceOverride && VALID_TTS_VOICES.has(voiceOverride)) {
        voice = voiceOverride;
        baseStyle =
          typeof styleOverride === 'string' && styleOverride.trim()
            ? styleOverride.trim().slice(0, 260)
            : guest?.ttsStyle || HOST_VOICE_STYLE;
      } else if (speakerRole === 'host') {
        voice = HOST_VOICE;
        baseStyle = HOST_VOICE_STYLE;
      } else {
        if (!guest) {
          res.status(400).json({ error: 'Convidado inválido para síntese de voz.' });
          return;
        }
        voice = guest.ttsVoice;
        baseStyle = guest.ttsStyle;
      }

      const cleanEmotion =
        typeof emotion === 'string' && emotion.trim() ? emotion.trim().slice(0, 90) : '';

      const dynamicStyle = cleanEmotion
        ? `Fale em Português do Brasil com ritmo ÁGIL, vivo e dinâmico de talk show ao vivo (nunca lento, arrastado ou monótono). Interprete com EMOÇÃO FORTE E AUTÊNTICA: ${cleanEmotion} — deixe essa emoção (raiva, tristeza, felicidade, indignação ou paixão) muito evidente na entonação, variação de volume e energia vocal. Personalidade vocal: ${baseStyle}`
        : `Fale em Português do Brasil com ritmo ÁGIL, vivo, enérgico e expressivo de talk show ao vivo (nunca lento, pausado demais ou sonolento), com emoção humana autêntica nas ênfases. Personalidade vocal: ${baseStyle}`;

      const clippedText = trimmed.slice(0, 1400);

      const synthesizeWithModel = (model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts') =>
        withRetry(
          () =>
            audioAi.interactions.create({
              model,
              input: [
                {
                  type: 'text',
                  text: clippedText,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: dynamicStyle,
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [
                  {
                    language: 'pt-BR',
                    voice,
                  },
                ],
              },
              store: false,
            }),
          2
        );

      let interaction;
      try {
        interaction = await synthesizeWithModel('gemini-3.8-flash-tts');
      } catch (primaryErr) {
        console.warn('[api/tts] falling back to gemini-3.8-flash-lite-tts:', primaryErr);
        interaction = await synthesizeWithModel('gemini-3.8-flash-lite-tts');
      }

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'O estúdio não conseguiu gerar o áudio desta fala.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      console.error('[api/tts error]', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Guarantee /api routes always return JSON (never fall through to HTML or Express default HTML error pages)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota da API do estúdio não encontrada.' });
  });

  app.use(
    (
      err: { status?: number; type?: string; message?: string },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!req.path.startsWith('/api')) {
        next(err);
        return;
      }
      if (err?.type === 'entity.too.large') {
        res.status(413).json({
          error: 'Áudio ou imagem grande demais. Tente uma gravação um pouco mais curta.',
        });
        return;
      }
      const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
      res.status(status).json({
        error: 'O estúdio encontrou um erro temporário ao processar sua requisição. Tente novamente.',
      });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`No Sofá da História running at http://localhost:${PORT}`);
  });
}

createApp();

