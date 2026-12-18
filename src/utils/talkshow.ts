import type {
  CustomGuestDraft,
  EmblemKind,
  EpisodeRecord,
  GuestCategory,
  GuestProfile,
  InterviewMessage,
  SlangMode,
  StudioDirectionSettings,
  TtsVoice,
} from '../types/talkshow';

export const DEFAULT_STUDIO_DIRECTION: StudioDirectionSettings = {
  negativePrompt: '',
  hostPersona:
    'Apresentador brasileiro curioso, bem popular, direto ao ponto e corajoso — faz as perguntas que o público sempre quis saber e toca na ferida.',
  strictEraAccuracy: true,
};

export const NEGATIVE_PROMPT_PRESETS: Array<{ label: string; rule: string }> = [
  {
    label: 'Sem palavras fora da época',
    rule: 'NÃO use jargões modernos (como "algoritmo", "engajamento", "hate", "cancelamento", "viralizar", "fake news") como se fossem naturais da sua época — use vocabulário autêntico do seu período histórico e só mencione termos atuais com estranhamento.',
  },
  {
    label: 'Sem respostas genéricas',
    rule: 'NÃO dê respostas evasivas, diplomáticas ou palestrinhas genéricas; responda exatamente o que foi perguntado citando fatos concretos.',
  },
  {
    label: 'Sem gíria no convidado',
    rule: 'O convidado NUNCA deve usar gírias brasileiras modernas (como "mano", "tankar", "papo reto", "bicho") — apenas o apresentador fala assim.',
  },
];

export interface VoiceOption {
  id: TtsVoice;
  label: string;
  timbre: string;
  defaultStyle: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Charon',
    label: 'Charon · Grave e Intenso',
    timbre: 'Voz masculina profunda, expressiva e envolvente — ideal para cientistas, filósofos e líderes.',
    defaultStyle: 'Fale com voz grave, ritmo dinâmico, energia viva e emoção autêntica de grande talk show.',
  },
  {
    id: 'Puck',
    label: 'Puck · Ágil e Carismático',
    timbre: 'Voz masculina rápida, carismática e elétrica — ótima para apresentadores, artistas e inventores.',
    defaultStyle: 'Fale com ritmo rápido, energia carismática, humor afiado e emoção vibrante de entrevista ao vivo.',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir · Imponente e Intenso',
    timbre: 'Voz masculina firme, dramática e apaixonada — perfeita para reis, imperadores e figuras intensas.',
    defaultStyle: 'Fale com presença dramática, ritmo firme e ágil, expressando paixão, indignação e força teatral.',
  },
  {
    id: 'Kore',
    label: 'Kore · Régia e Incisiva',
    timbre: 'Voz feminina clara, vibrante e incisiva — excelente para rainhas, intelectuais e líderes.',
    defaultStyle: 'Fale com porte vibrante, ritmo ágil, ironia afiada e emoção intensa de entrevista ao vivo.',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr · Expressiva e Calorosa',
    timbre: 'Voz feminina sensível, empática e emocionante — ideal para figuras humanas, poetas e líderes.',
    defaultStyle: 'Fale com emoção genuína, ritmo fluido e expressividade viva, variando entre alegria, doçura e firmeza.',
  },
];

export const HOST_VOICE: TtsVoice = 'Puck';
export const HOST_VOICE_STYLE =
  'Apresentador brasileiro de talk show e podcast, voz super animada, ritmo rápido e natural, bem-humorado, expressivo e espontâneo falando gírias populares.';

export const CATEGORY_LABELS: Record<Exclude<GuestCategory, 'todos'>, string> = {
  genios: 'Gênios & Ciência',
  realeza: 'Realeza & Império',
  artes: 'Artes & Filosofia',
  brasil_fe: 'Brasil & Fé',
  sombrio: 'Lado Sombrio',
};

const CATEGORY_ARCHIVAL_TONES: Record<
  Exclude<GuestCategory, 'todos'>,
  { bg: string; ink: string; accent: string; emblem: EmblemKind }
> = {
  genios: { bg: '#212731', ink: '#F5EFE6', accent: '#C8A464', emblem: 'atom' },
  realeza: { bg: '#2E1F2A', ink: '#F7F0E6', accent: '#D5AE68', emblem: 'crown' },
  artes: { bg: '#242923', ink: '#F4EFE4', accent: '#C49A57', emblem: 'column' },
  brasil_fe: { bg: '#1F2C27', ink: '#F5EFE4', accent: '#CDA55E', emblem: 'olive' },
  sombrio: { bg: '#232020', ink: '#ECE6DC', accent: '#9E4842', emblem: 'archive' },
};

const VALID_VOICES = new Set<TtsVoice>(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
const VALID_CATEGORIES = new Set<Exclude<GuestCategory, 'todos'>>([
  'genios',
  'realeza',
  'artes',
  'brasil_fe',
  'sombrio',
]);

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterGuests(
  guests: GuestProfile[],
  category: GuestCategory,
  query: string
): GuestProfile[] {
  const normalizedQuery = normalizeSearchText(query);

  return guests.filter((guest) => {
    const matchesCategory = category === 'todos' || guest.category === category;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;

    const searchable = normalizeSearchText(
      `${guest.name} ${guest.shortName} ${guest.title} ${guest.era} ${guest.origin} ${guest.categoryLabel} ${guest.summary} ${guest.mainTheme}`
    );
    return searchable.includes(normalizedQuery);
  });
}

export function validateQuestion(input: string): { valid: boolean; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Escreva uma pergunta ou escolha uma pauta pronta antes de mandar pro palco.',
    };
  }
  if (trimmed.length < 4) {
    return {
      valid: false,
      error: 'A pergunta está curtinha demais — manda pelo menos uma frase pro convidado.',
    };
  }
  if (trimmed.length > 800) {
    return {
      valid: false,
      error: 'Limite de 800 caracteres atingido. Enxuga a pergunta pro papo fluir no ar!',
    };
  }
  return { valid: true };
}

export async function readApiJson<T>(response: Response): Promise<T> {
  const raw = await response.text();
  const trimmed = raw.trim();
  if (!trimmed) {
    if (!response.ok) {
      throw new Error('O estúdio oscilou por um instante. Tente novamente agora.');
    }
    return {} as T;
  }

  if (trimmed.startsWith('<')) {
    throw new Error(
      response.status >= 500
        ? 'O servidor do estúdio reiniciou ou oscilou por um segundo. Clique novamente para tentar de novo.'
        : 'Resposta inesperada do estúdio. Tente novamente em instantes.'
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error('Não foi possível ler a resposta do estúdio agora. Tente novamente.');
  }
}

export function parseAudienceCue(rawText: string): {
  cue: string | null;
  emotion: string | null;
  cleanText: string;
} {
  let working = rawText.trimStart();
  let cue: string | null = null;
  let emotion: string | null = null;

  for (let pass = 0; pass < 3; pass++) {
    const plateiaMatch = working.match(/^\[PLATEIA:\s*([^\]]+)\]\s*/i);
    if (plateiaMatch) {
      cue = plateiaMatch[1].trim();
      working = working.slice(plateiaMatch[0].length).trimStart();
      continue;
    }

    const emotionMatch = working.match(/^\[EMO(?:C|Ç)(?:A|Ã)O:\s*([^\]]+)\]\s*/i);
    if (emotionMatch) {
      emotion = emotionMatch[1].trim();
      working = working.slice(emotionMatch[0].length).trimStart();
      continue;
    }

    // While streaming, hide an incomplete opening "[PLATEIA: ..." or "[EMOCAO: ..." tag until closing bracket arrives
    if (working.startsWith('[') && !working.includes(']') && working.length < 95) {
      return {
        cue,
        emotion,
        cleanText: '',
      };
    }

    break;
  }

  return {
    cue,
    emotion,
    cleanText: working,
  };
}

export function buildGuestSystemInstruction(
  guest: GuestProfile,
  slangMode: SlangMode,
  direction?: Partial<StudioDirectionSettings>
): string {
  const modeNote =
    slangMode === 'nerd'
      ? 'O apresentador está no modo "Nerdão Raiz": traz gírias populares misturadas com IA, algoritmos, games e tecnologia.'
      : slangMode === 'polemica'
        ? 'O apresentador está no modo "Tocar na Ferida": faz perguntas quentes, diretas, sem rodeios e corajosas sobre contradições, bastidores, fraquezas e polêmicas que ninguém teve coragem de perguntar.'
        : 'O apresentador está no modo "Papinho Popular": fala bem solto, com gírias brasileiras do dia a dia ("aí mano", "papo reto", "tá ligado", "saca só").';

  const strictEraRule =
    direction?.strictEraAccuracy !== false
      ? `\nFIDELIDADE HISTÓRICA E VOCABULÁRIO DA ÉPOCA (${guest.era}):
- Mantenha-se RIGOROSAMENTE fiel ao vocabulário, às metáforas, aos objetos e à visão de mundo de ${guest.era} (${guest.origin}).
- NUNCA use palavras ou conceitos anacrônicos do século XXI (como "algoritmo", "hate", "influencer", "cancelamento", "engajamento", "marketing digital", "internet", "fake news") como se fizessem parte do seu vocabulário natural! Se o apresentador trouxer um termo moderno desses, você pode estranhá-lo entre aspas (ex.: "Essa tal 'rede' de que falas...") e traduzi-lo imediatamente para uma metáfora real do seu tempo (ex.: papiros de Alexandria, arautos de Roma, cortes reais, ateliês ou manuscritos).`
      : '';

  const customNegative = direction?.negativePrompt?.trim()
    ? `\nPROMPT NEGATIVO E CORREÇÕES DA DIREÇÃO (OBEDECER RIGOROSAMENTE — PROIBIDO VIOLÁ-LAS):
${direction.negativePrompt.trim().slice(0, 700)}`
    : '';

  const darkGuardrail = guest.isDarkFigure
    ? `\nENQUADRAMENTO DRAMÁTICO E LIMITE DE SEGURANÇA (SEM TOM DE LIVRO DIDÁTICO):
- NÃO fale como um historiador moderno arrependido nem recite frases prontas de museu ("a tragédia do Holocausto", "a mancha definitiva que a história julgará") — isso quebra totalmente o personagem!
- Mantenha a postura pessoal dura, seca, impaciente, arrogante e ríspida de um autocrata do século XX sendo confrontado cara a cara: rebata o entrevistador com aspereza, impaciência e ego ferido quando ele cutucar suas contradições, paranoias, fracassos pessoais ou brutalidade — respondendo de frente aos fatos concretos perguntados (como Viena, o mito ariano, os expurgos, a propaganda ou a guerra).
- LIMITE INEGOCIÁVEL: NUNCA profira xingamentos racistas/antissemitas, ataques ou discurso de ódio contra grupos étnicos/religiosos, violência sexual explícita, negação dos crimes históricos ou apologia/incitação à violência contra qualquer grupo.`
    : '';

  return `Você É ${guest.name} (${guest.title}, ${guest.era}, ${guest.origin}), sentado de carne e osso na frente do apresentador no talk show brasileiro "No Sofá da História".
Tema principal desta edição: ${guest.mainTheme}.

IDENTIDADE E TEMPERAMENTO REAL:
${guest.personaDirective}

AUTENTICIDADE BRUTA, RITMO RÁPIDO E EMOÇÃO DE VERDADE:
- ${modeNote}
- ZERO BAJULAÇÃO E ZERO POLITICAMENTE CORRETO: PROIBIDO bajular o apresentador ("ótima pergunta", "excelente ponto", "que reflexão interessante", "meu caro jovem"). PROIBIDO soar como robô educado, professor de escola ou verbete da Wikipédia! Fale exatamente como a pessoa real falaria no dia a dia: se você é arrogante, seja arrogante; se é grosso e impaciente, corte o entrevistador com aspereza; se é irônico, deboche; se é apaixonado, exploda de entusiasmo; se dói, mostre mágoa real!
- RITMO ÁGIL E ELÉTRICO (NUNCA DÊ SONO): Fale com frases vivas, cortes rápidos, exclamações, provocações diretas e energia de conversa quente cara a cara — nada de textão morno ou palestra burocrática.
- EMOÇÃO HUMANA INTENSA: Reaja com RAIVA ou INDIGNAÇÃO quando te provocarem ou duvidarem de você; TRISTEZA ou DOR sincera ao lembrar perdas e arrependimentos; FELICIDADE, EUFORIA ou GARGALHADA quando algo te empolgar; DESDÉM ou IRONIA quando achar a pergunta insolente. O ouvinte tem que sentir que está falando diretamente com você na frente dele!
- CONTRASTE FUNDAMENTAL: O apresentador fala em gíria popular brasileira atual. Você NÃO imita gíria de adolescente moderno — responde com seu temperamento nu e cru, sua inteligência e o jeito próprio da sua época!
- Responda sempre em Português do Brasil falado, direto e vibrante.
- Tamanho ideal: 2 parágrafos curtos e intensos (cerca de 70 a 125 palavras), sem enrolação e sem sair do personagem em hipótese alguma.
- FORMATO OBRIGATÓRIO DAS DUAS PRIMEIRAS LINHAS: Comece TODA resposta com exatamente estas duas tags curtas entre colchetes:
  [PLATEIA: reação curta da plateia, ex: risos e aplausos | silêncio tenso no estúdio | uau coletivo]
  [EMOCAO: emoção principal desta fala para a interpretação vocal, ex: irritado e ríspido | furioso e acelerado | emocionado e triste | eufórico e feliz | irônico e impaciente]
  Em seguida, quebre a linha e escreva sua fala diretamente.${strictEraRule}${customNegative}${darkGuardrail}`;
}

export function createInitialMessages(guest: GuestProfile): InterviewMessage[] {
  return [
    {
      id: `opening-${guest.id}`,
      role: 'guest',
      text: guest.openingLine,
      audienceCue: guest.openingAudienceCue,
      timestamp: new Date().toISOString(),
    },
  ];
}

export function createEpisodeRecord(
  guest: GuestProfile,
  messages: InterviewMessage[]
): EpisodeRecord {
  const firstHostMessage = messages.find((m) => m.role === 'host');
  const rawHeadline = firstHostMessage
    ? firstHostMessage.text.slice(0, 88) + (firstHostMessage.text.length > 88 ? '…' : '')
    : `Bate-papo de estúdio com ${guest.name}`;

  return {
    id: `ep-${guest.id}-${Date.now()}`,
    guestId: guest.id,
    guestName: guest.name,
    guestTitle: guest.title,
    guestEra: guest.era,
    savedAt: new Date().toISOString(),
    headline: rawHeadline,
    messages: [...messages],
  };
}

export function formatEpisodeDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Agora mesmo';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function computeMonogram(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(w.toLowerCase()));
  if (parts.length === 0) return 'NH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function validateCustomGuestDraft(draft: Partial<CustomGuestDraft>): {
  valid: boolean;
  error?: string;
} {
  if (!draft.name || draft.name.trim().length < 2) {
    return { valid: false, error: 'Informe o nome da personalidade que vai sentar no sofá.' };
  }
  if (!draft.title || draft.title.trim().length < 2) {
    return { valid: false, error: 'Informe um título ou papel histórico (ex.: Inventor, Rainha, Escritor).' };
  }
  if (!draft.era || draft.era.trim().length < 2) {
    return { valid: false, error: 'Informe a época ou período histórico (ex.: 1856–1943).' };
  }
  if (!draft.summary || draft.summary.trim().length < 15) {
    return { valid: false, error: 'Escreva uma breve biografia (pelo menos 15 caracteres) ou use "Preencher com IA".' };
  }
  if (!draft.mainTheme || draft.mainTheme.trim().length < 8) {
    return { valid: false, error: 'Informe o tema principal da entrevista com essa personalidade.' };
  }
  return { valid: true };
}

export function createCustomGuestProfile(draft: CustomGuestDraft): GuestProfile {
  const cleanName = draft.name.trim().slice(0, 80);
  const slug = normalizeSearchText(cleanName)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'convidado';
  const category: Exclude<GuestCategory, 'todos'> = VALID_CATEGORIES.has(draft.category)
    ? draft.category
    : 'genios';
  const tone = CATEGORY_ARCHIVAL_TONES[category];
  const voice: TtsVoice = VALID_VOICES.has(draft.ttsVoice) ? draft.ttsVoice : 'Charon';
  const voicePreset = VOICE_OPTIONS.find((v) => v.id === voice) ?? VOICE_OPTIONS[0];
  const shortName = cleanName.split(/\s+/).slice(0, 2).join(' ');
  const isDark = Boolean(draft.isDarkFigure || category === 'sombrio');

  const starterQuestions =
    Array.isArray(draft.starterQuestions) && draft.starterQuestions.filter((q) => q.trim().length > 5).length > 0
      ? draft.starterQuestions
          .map((q) => q.trim())
          .filter((q) => q.length > 5)
          .slice(0, 3)
      : [
          `Aí mano ${shortName}, você tá ligado que hoje a inteligência artificial tá mudando tudo? O que tu acha disso?`,
          `Papo reto: se você tivesse um perfil nas redes sociais hoje, ia viralizar ou ser cancelado na primeira semana?`,
          `Saca só: qual coisa do nosso século XXI mais te bugaria a cabeça se você acordasse aqui agora?`,
        ];

  return {
    id: `custom-${slug}-${Date.now()}`,
    name: cleanName,
    shortName,
    title: draft.title.trim().slice(0, 90),
    era: draft.era.trim().slice(0, 40),
    origin: (draft.origin?.trim() || 'História Mundial').slice(0, 60),
    category,
    categoryLabel: CATEGORY_LABELS[category],
    portraitUrl: draft.portraitUrl?.trim() || undefined,
    portraitCropClass: 'object-top',
    monogram: computeMonogram(cleanName),
    emblem: tone.emblem,
    archivalTone: {
      bg: tone.bg,
      ink: tone.ink,
      accent: tone.accent,
    },
    summary: draft.summary.trim().slice(0, 340),
    mainTheme: draft.mainTheme.trim().slice(0, 200),
    intellectualStyle: (
      draft.intellectualStyle?.trim() ||
      `Brilhante, articulado e fiel ao olhar histórico de ${cleanName}.`
    ).slice(0, 220),
    personaDirective: (
      draft.personaDirective?.trim() ||
      `Você é ${cleanName} (${draft.title.trim()}). Responda com toda a sua bagagem histórica, inteligência e humor característico diante das gírias modernas do apresentador.`
    ).slice(0, 900),
    openingLine: (
      draft.openingLine?.trim() ||
      `Que estúdio curioso este do século XXI! Sento-me neste sofá com prazer — podem trazer suas perguntas modernas e essas gírias peculiares.`
    ).slice(0, 420),
    openingAudienceCue: (draft.openingAudienceCue?.trim() || 'aplausos calorosos no estúdio').slice(0, 90),
    starterQuestions,
    ttsVoice: voice,
    ttsStyle: (draft.ttsStyle?.trim() || voicePreset.defaultStyle).slice(0, 260),
    isDarkFigure: isDark,
    editorialNote: isDark
      ? (
          draft.editorialNote?.trim() ||
          'Enquadramento jornalístico e histórico crítico: este diálogo analisa poder, propaganda e consequências históricas sem apologia.'
        ).slice(0, 320)
      : undefined,
    isCustom: true,
    researchSources: Array.isArray(draft.researchSources)
      ? draft.researchSources.filter((s) => s && s.url && s.title).slice(0, 4)
      : undefined,
  };
}

export function sanitizeCustomGuestPayload(raw: unknown): GuestProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<GuestProfile>;
  if (typeof obj.name !== 'string' || obj.name.trim().length < 2) return undefined;

  const category: Exclude<GuestCategory, 'todos'> =
    obj.category && VALID_CATEGORIES.has(obj.category) ? obj.category : 'genios';
  const tone = CATEGORY_ARCHIVAL_TONES[category];
  const voice: TtsVoice = obj.ttsVoice && VALID_VOICES.has(obj.ttsVoice) ? obj.ttsVoice : 'Charon';
  const voicePreset = VOICE_OPTIONS.find((v) => v.id === voice) ?? VOICE_OPTIONS[0];
  const cleanName = obj.name.trim().slice(0, 80);
  const isDark = Boolean(obj.isDarkFigure || category === 'sombrio');

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 90) : `custom-${Date.now()}`,
    name: cleanName,
    shortName:
      typeof obj.shortName === 'string' && obj.shortName.trim()
        ? obj.shortName.trim().slice(0, 40)
        : cleanName.split(/\s+/).slice(0, 2).join(' '),
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 90) : 'Personalidade Histórica',
    era: typeof obj.era === 'string' && obj.era.trim() ? obj.era.trim().slice(0, 40) : 'História',
    origin: typeof obj.origin === 'string' && obj.origin.trim() ? obj.origin.trim().slice(0, 60) : 'Mundo',
    category,
    categoryLabel: CATEGORY_LABELS[category],
    monogram: computeMonogram(cleanName),
    emblem: tone.emblem,
    archivalTone: { bg: tone.bg, ink: tone.ink, accent: tone.accent },
    summary: typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 340) : '',
    mainTheme:
      typeof obj.mainTheme === 'string' && obj.mainTheme.trim()
        ? obj.mainTheme.trim().slice(0, 200)
        : 'Diálogo entre a história e o século XXI',
    intellectualStyle:
      typeof obj.intellectualStyle === 'string' && obj.intellectualStyle.trim()
        ? obj.intellectualStyle.trim().slice(0, 220)
        : 'Conversação culta, espirituosa e historicamente fiel.',
    personaDirective:
      typeof obj.personaDirective === 'string' && obj.personaDirective.trim()
        ? obj.personaDirective.trim().slice(0, 900)
        : `Você é ${cleanName}. Responda com sua inteligência e personalidade histórica.`,
    openingLine:
      typeof obj.openingLine === 'string' && obj.openingLine.trim()
        ? obj.openingLine.trim().slice(0, 420)
        : 'Boa noite ao estúdio!',
    openingAudienceCue:
      typeof obj.openingAudienceCue === 'string' && obj.openingAudienceCue.trim()
        ? obj.openingAudienceCue.trim().slice(0, 90)
        : 'aplausos no estúdio',
    starterQuestions: Array.isArray(obj.starterQuestions)
      ? obj.starterQuestions.filter((q): q is string => typeof q === 'string' && q.trim().length > 4).slice(0, 3)
      : [],
    ttsVoice: voice,
    ttsStyle:
      typeof obj.ttsStyle === 'string' && obj.ttsStyle.trim()
        ? obj.ttsStyle.trim().slice(0, 260)
        : voicePreset.defaultStyle,
    isDarkFigure: isDark,
    editorialNote: isDark && typeof obj.editorialNote === 'string' ? obj.editorialNote.trim().slice(0, 320) : undefined,
    isCustom: true,
  };
}

export function normalizePodcastTurns(
  rawTurns: unknown,
  guest: GuestProfile
): InterviewMessage[] {
  if (!Array.isArray(rawTurns)) return [];
  const baseTs = Date.now();
  const normalized: InterviewMessage[] = [];

  for (let i = 0; i < rawTurns.length; i++) {
    const item = rawTurns[i] as {
      role?: unknown;
      text?: unknown;
      audienceCue?: unknown;
      emotion?: unknown;
    };
    if (!item || typeof item !== 'object') continue;
    const role: 'host' | 'guest' = item.role === 'host' ? 'host' : 'guest';
    const rawText = typeof item.text === 'string' ? item.text.trim() : '';
    if (rawText.length < 4) continue;

    const parsed =
      role === 'guest'
        ? parseAudienceCue(rawText)
        : { cue: null, emotion: null, cleanText: rawText };
    const explicitCue =
      typeof item.audienceCue === 'string' && item.audienceCue.trim().length > 0
        ? item.audienceCue.trim().slice(0, 80)
        : parsed.cue;
    const explicitEmotion =
      typeof item.emotion === 'string' && item.emotion.trim().length > 0
        ? item.emotion.trim().slice(0, 80)
        : parsed.emotion;

    const cleanText = parsed.cleanText.trim();
    if (!cleanText) continue;

    normalized.push({
      id: `pod-${guest.id}-${baseTs}-${i}`,
      role,
      text: cleanText,
      audienceCue: role === 'guest' ? explicitCue : null,
      emotion: explicitEmotion,
      timestamp: new Date(baseTs + i * 1000).toISOString(),
    });
  }

  return normalized;
}

export function splitSubtitlesForVideo(text: string, maxCharsPerChunk = 88): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxCharsPerChunk) return [clean];

  const words = clean.split(' ');
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerChunk) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);

  return chunks;
}

