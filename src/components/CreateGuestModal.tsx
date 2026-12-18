import {
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  Mic,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CustomGuestDraft,
  GuestCategory,
  GuestProfile,
  GuestResearchSource,
  TtsVoice,
} from '../types/talkshow';
import {
  CATEGORY_LABELS,
  VOICE_OPTIONS,
  computeMonogram,
  createCustomGuestProfile,
  readApiJson,
  validateCustomGuestDraft,
} from '../utils/talkshow';

interface CreateGuestModalProps {
  open: boolean;
  initialName?: string;
  onClose: () => void;
  onCreateGuest: (guest: GuestProfile, openInStudio?: boolean) => void;
}

const DEFAULT_DRAFT: CustomGuestDraft = {
  name: '',
  title: '',
  era: '',
  origin: '',
  category: 'genios',
  summary: '',
  mainTheme: '',
  intellectualStyle: '',
  personaDirective: '',
  openingLine: '',
  openingAudienceCue: 'aplausos calorosos na plateia',
  starterQuestions: [],
  ttsVoice: 'Charon',
  ttsStyle: VOICE_OPTIONS[0].defaultStyle,
  portraitUrl: undefined,
  isDarkFigure: false,
  editorialNote: '',
  researchSources: [],
};

const SELECTABLE_CATEGORIES: Array<Exclude<GuestCategory, 'todos'>> = [
  'genios',
  'realeza',
  'artes',
  'brasil_fe',
  'sombrio',
];

async function resizeImageFileToDataUrl(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Falha ao processar a imagem.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export function CreateGuestModal({
  open,
  initialName = '',
  onClose,
  onCreateGuest,
}: CreateGuestModalProps) {
  const [draft, setDraft] = useState<CustomGuestDraft>(DEFAULT_DRAFT);
  const [isDrafting, setIsDrafting] = useState(false);
  const [researchNote, setResearchNote] = useState<string | null>(null);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastAutoResearchedRef = useRef<string>('');

  const runCandidateResearch = useCallback(async (targetName: string, existingTheme = '') => {
    const cleanTarget = targetName.trim();
    if (cleanTarget.length < 2) {
      setFormError(
        'Digite o nome da personalidade (ex.: Nikola Tesla, Ayrton Senna, Frida Kahlo, Machado de Assis) antes de pesquisar.'
      );
      return;
    }

    setFormError(null);
    setResearchNote(null);
    setPortraitFailed(false);
    setIsDrafting(true);

    try {
      const response = await fetch('/api/guests/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanTarget,
          customNotes: existingTheme.trim() || undefined,
        }),
      });
      const data = await readApiJson<{
        draft?: Partial<CustomGuestDraft>;
        photoFound?: boolean;
        researchSources?: GuestResearchSource[];
        error?: string;
      }>(response);

      if (!response.ok || !data.draft) {
        throw new Error(data.error || 'Não foi possível pesquisar este convidado agora.');
      }

      const aiDraft = data.draft;
      const sources = Array.isArray(data.researchSources)
        ? data.researchSources
        : Array.isArray(aiDraft.researchSources)
          ? aiDraft.researchSources
          : [];

      setDraft((prev) => ({
        ...prev,
        name: aiDraft.name?.trim() || prev.name || cleanTarget,
        title: aiDraft.title?.trim() || prev.title,
        era: aiDraft.era?.trim() || prev.era,
        origin: aiDraft.origin?.trim() || prev.origin,
        category: aiDraft.category || prev.category,
        summary: aiDraft.summary?.trim() || prev.summary,
        mainTheme: aiDraft.mainTheme?.trim() || prev.mainTheme,
        intellectualStyle: aiDraft.intellectualStyle?.trim() || prev.intellectualStyle,
        personaDirective: aiDraft.personaDirective?.trim() || prev.personaDirective,
        openingLine: aiDraft.openingLine?.trim() || prev.openingLine,
        openingAudienceCue: aiDraft.openingAudienceCue?.trim() || prev.openingAudienceCue,
        starterQuestions: Array.isArray(aiDraft.starterQuestions)
          ? aiDraft.starterQuestions.slice(0, 3)
          : prev.starterQuestions,
        ttsVoice: aiDraft.ttsVoice || prev.ttsVoice,
        ttsStyle: aiDraft.ttsStyle?.trim() || prev.ttsStyle,
        portraitUrl: aiDraft.portraitUrl || prev.portraitUrl,
        isDarkFigure: Boolean(aiDraft.isDarkFigure),
        editorialNote: aiDraft.editorialNote?.trim() || prev.editorialNote,
        researchSources: sources,
      }));

      setResearchNote(
        data.photoFound
          ? 'Pesquisa concluída e foto encontrada automaticamente! Revise se quiser ou salve direto no camarim.'
          : 'Pesquisa concluída! Não encontramos retrato aberto na Wikipédia para este nome — você pode subir uma foto ou usar o medalhão editorial.'
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao pesquisar convidado.');
    } finally {
      setIsDrafting(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      previewAudioRef.current?.pause();
      previewAudioRef.current = null;
      setIsPlayingPreview(false);
      setFormError(null);
      setVoiceError(null);
      setResearchNote(null);
      lastAutoResearchedRef.current = '';
      return;
    }

    const prefill = initialName.trim();
    if (prefill && prefill !== lastAutoResearchedRef.current) {
      lastAutoResearchedRef.current = prefill;
      setDraft({ ...DEFAULT_DRAFT, name: prefill });
      void runCandidateResearch(prefill);
    }
  }, [open, initialName, runCandidateResearch]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const stopVoicePreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setIsPlayingPreview(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setPortraitFailed(false);
    try {
      const resized = await resizeImageFileToDataUrl(file);
      setDraft((prev) => ({ ...prev, portraitUrl: resized }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível carregar a imagem.');
    }
  };

  const handleSelectVoice = (voiceId: TtsVoice) => {
    const preset = VOICE_OPTIONS.find((v) => v.id === voiceId);
    setDraft((prev) => ({
      ...prev,
      ttsVoice: voiceId,
      ttsStyle: preset ? preset.defaultStyle : prev.ttsStyle,
    }));
  };

  const handleTestVoice = async () => {
    setVoiceError(null);
    if (isPlayingPreview) {
      stopVoicePreview();
      return;
    }

    const sampleText =
      draft.openingLine.trim() ||
      `Boa noite ao estúdio do No Sofá da História! Eu sou ${
        draft.name.trim() || 'o seu novo convidado'
      } e estou pronto para encarar suas perguntas.`;

    setIsTestingVoice(true);
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sampleText.slice(0, 320),
          voiceOverride: draft.ttsVoice,
          styleOverride: draft.ttsStyle,
        }),
      });
      const data = await readApiJson<{
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      }>(response);
      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Falha ao sintetizar prévia da voz.');
      }
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      previewAudioRef.current = audio;
      setIsPlayingPreview(true);
      audio.onended = () => setIsPlayingPreview(false);
      audio.onerror = () => {
        setIsPlayingPreview(false);
        setVoiceError('Não foi possível reproduzir a prévia neste navegador.');
      };
      await audio.play();
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Erro ao testar voz sintetizada.');
    } finally {
      setIsTestingVoice(false);
    }
  };

  const saveCandidate = (openInStudio: boolean) => {
    setFormError(null);
    const validation = validateCustomGuestDraft(draft);
    if (!validation.valid) {
      setFormError(validation.error ?? 'Preencha ou pesquise os campos obrigatórios.');
      return;
    }

    stopVoicePreview();
    const profile = createCustomGuestProfile(draft);
    onCreateGuest(profile, openInStudio);
    setDraft(DEFAULT_DRAFT);
    setResearchNote(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveCandidate(false);
  };

  const hasPreviewInfo = Boolean(draft.title || draft.summary || draft.portraitUrl);
  const showPortraitImg = Boolean(draft.portraitUrl) && !portraitFailed;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-guest-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181614]/70 p-4 sm:p-6 overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-[#F8F5EF] border border-[#D8CFC0] rounded-md shadow-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E0D8CA] flex items-start justify-between gap-4 bg-[#F3EFE6]">
          <div>
            <p className="text-xs font-medium tracking-widest uppercase text-[#7A542E] mb-1">
              Elenco Aberto · Pesquisa na Web & Foto Automática
            </p>
            <h2
              id="create-guest-title"
              className="font-serif text-2xl font-semibold text-[#181614]"
            >
              Incluir Novo Convidado na Lista
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de novo convidado"
            className="inline-flex items-center justify-center w-9 h-9 rounded-md text-[#5C554C] hover:text-[#181614] hover:bg-[#E7E0D3] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Step 1: Search Any Person + Fetch Bio & Photo */}
          <div className="p-4 rounded-md bg-[#F3EFE6] border border-[#DED5C5]">
            <label htmlFor="custom-guest-name" className="block text-xs font-semibold text-[#181614] mb-1.5">
              1. Quem você quer incluir no sofá? *
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="custom-guest-name"
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runCandidateResearch(draft.name, draft.mainTheme);
                  }
                }}
                placeholder="Ex.: Nikola Tesla, Ayrton Senna, Frida Kahlo, Pelé, Machado de Assis..."
                className="flex-1 px-3.5 py-2.5 text-sm bg-[#FBF9F5] text-[#181614] placeholder:text-[#8A8175] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => void runCandidateResearch(draft.name, draft.mainTheme)}
                disabled={isDrafting}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                {isDrafting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Pesquisando e buscando foto…</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" aria-hidden="true" />
                    <span>Pesquisar e Buscar Foto</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-[#5C554C] mt-2 leading-relaxed">
              Digite o nome de qualquer personalidade (histórica ou atual) e clique em{' '}
              <strong>Pesquisar e Buscar Foto</strong>. O sistema faz a pesquisa automaticamente,
              traz o retrato, preenche a biografia e sugere a voz ideal.
            </p>

            {researchNote && (
              <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded bg-[#FBF9F5] border border-[#D8CFC0] text-xs text-[#2E5B37]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{researchNote}</span>
              </div>
            )}
          </div>

          {/* Live Portrait & Candidate Preview Card */}
          {hasPreviewInfo && (
            <div
              data-testid="candidate-research-preview"
              className="p-4 rounded-md bg-[#FBF9F5] border border-[#DDD4C4] flex flex-col sm:flex-row gap-4 items-start"
            >
              <div className="relative w-28 h-32 rounded-md overflow-hidden border border-[#D6CCBC] bg-[#212731] shrink-0 flex items-center justify-center">
                {showPortraitImg ? (
                  <>
                    <img
                      src={draft.portraitUrl}
                      alt={`Foto de ${draft.name || 'novo convidado'}`}
                      referrerPolicy="no-referrer"
                      onError={() => setPortraitFailed(true)}
                      className="w-full h-full object-cover object-top"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({ ...prev, portraitUrl: undefined }));
                        setPortraitFailed(false);
                      }}
                      aria-label="Remover foto"
                      className="absolute top-1 right-1 w-6 h-6 rounded bg-[#181614]/80 text-[#F8F5EF] flex items-center justify-center hover:bg-[#A32020] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <span className="font-serif text-3xl font-semibold text-[#F5EFE6]">
                    {computeMonogram(draft.name || 'NC')}
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div>
                  <p className="font-serif text-xl font-semibold text-[#181614] leading-snug">
                    {draft.name || 'Novo Convidado'}
                  </p>
                  <p className="text-xs font-medium text-[#7A542E]">
                    {[draft.title, draft.era, draft.origin].filter(Boolean).join(' · ')}
                  </p>
                </div>

                {draft.summary && (
                  <p className="text-xs text-[#4B453D] leading-relaxed">{draft.summary}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-[#181614] bg-[#EFEAE0] hover:bg-[#E4DCCD] border border-[#CFC5B5] rounded-md transition-colors cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#7A542E]" aria-hidden="true" />
                    <span>{showPortraitImg ? 'Trocar foto do dispositivo' : 'Enviar foto do dispositivo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePhotoUpload(e)}
                      className="sr-only"
                    />
                  </label>
                </div>

                {draft.researchSources && draft.researchSources.length > 0 && (
                  <div className="pt-2 border-t border-[#ECE5D8]">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#787066] mb-1">
                      Fontes consultadas na pesquisa
                    </p>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {draft.researchSources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#7A542E] hover:text-[#A32020] underline underline-offset-2"
                        >
                          <span className="truncate max-w-[200px]">{src.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Core Identity Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="custom-guest-title" className="block text-xs font-semibold text-[#3F3A34] mb-1.5">
                Título / Papel *
              </label>
              <input
                id="custom-guest-title"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Ex.: Inventor da Corrente Alternada"
                className="w-full px-3.5 py-2 text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
              />
            </div>

            <div>
              <label htmlFor="custom-guest-era" className="block text-xs font-semibold text-[#3F3A34] mb-1.5">
                Época / Período *
              </label>
              <input
                id="custom-guest-era"
                type="text"
                value={draft.era}
                onChange={(e) => setDraft((prev) => ({ ...prev, era: e.target.value }))}
                placeholder="Ex.: 1856–1943"
                className="w-full px-3.5 py-2 text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
              />
            </div>

            <div>
              <label htmlFor="custom-guest-origin" className="block text-xs font-semibold text-[#3F3A34] mb-1.5">
                Origem
              </label>
              <input
                id="custom-guest-origin"
                type="text"
                value={draft.origin}
                onChange={(e) => setDraft((prev) => ({ ...prev, origin: e.target.value }))}
                placeholder="Ex.: Brasil · Império Austríaco / EUA"
                className="w-full px-3.5 py-2 text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
              />
            </div>

            <div>
              <label htmlFor="custom-guest-category" className="block text-xs font-semibold text-[#3F3A34] mb-1.5">
                Categoria no Camarim
              </label>
              <select
                id="custom-guest-category"
                value={draft.category}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    category: e.target.value as Exclude<GuestCategory, 'todos'>,
                    isDarkFigure: e.target.value === 'sombrio' ? true : prev.isDarkFigure,
                  }))
                }
                className="w-full px-3.5 py-2 text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
              >
                {SELECTABLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bio & Main Theme */}
          <div>
            <label htmlFor="custom-guest-summary" className="block text-xs font-semibold text-[#3F3A34] mb-1.5">
              Breve biografia *
            </label>
            <textarea
              id="custom-guest-summary"
              rows={2}
              value={draft.summary}
              onChange={(e) => setDraft((prev) => ({ ...prev, summary: e.target.value }))}
              placeholder="Resumo direto de quem é/foi essa personalidade e por que marcou a história..."
              className="w-full px-3.5 py-2 text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] resize-none"
            />
          </div>

          <div>
            <label htmlFor="custom-guest-theme" className="block text-xs font-semibold text-[#3F3A34] mb-1.5">
              Tema principal da entrevista *
            </label>
            <input
              id="custom-guest-theme"
              type="text"
              value={draft.mainTheme}
              onChange={(e) => setDraft((prev) => ({ ...prev, mainTheme: e.target.value }))}
              placeholder="Ex.: Carros elétricos, Wi-Fi e o futuro da energia limpa no século XXI"
              className="w-full px-3.5 py-2 text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
            />
          </div>

          {/* Manual Photo Upload (shown before preview exists) */}
          {!hasPreviewInfo && (
            <div className="pt-3 border-t border-[#E2DACB]">
              <p className="text-xs font-semibold text-[#3F3A34] mb-2">
                Foto do convidado (buscada automaticamente na pesquisa ou enviada por você)
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#181614] bg-[#FBF9F5] border border-[#CFC5B5] hover:bg-[#EFEAE0] rounded-md transition-colors cursor-pointer min-h-[40px]">
                  <ImagePlus className="w-4 h-4 text-[#7A542E]" aria-hidden="true" />
                  <span>Enviar foto do dispositivo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="sr-only"
                  />
                </label>
                <span className="text-[11px] text-[#6B6359]">
                  Dica: ao clicar em <strong>Pesquisar e Buscar Foto</strong>, o retrato é preenchido sozinho.
                </span>
              </div>
            </div>
          )}

          {/* Voice Synthesizer Designer */}
          <div className="pt-4 border-t border-[#E2DACB] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#181614]">
                  Sintetizador de Voz do Convidado
                </h3>
                <p className="text-xs text-[#6B6359]">
                  Escolha o timbre neural e ajuste o jeito de falar para o palco, podcast e vídeo.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleTestVoice()}
                disabled={isTestingVoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#181614] bg-[#EFEAE0] hover:bg-[#E2DACB] border border-[#CFC5B5] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                {isTestingVoice ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Sintetizando…</span>
                  </>
                ) : isPlayingPreview ? (
                  <>
                    <Square className="w-3 h-3 fill-current text-[#A32020]" aria-hidden="true" />
                    <span className="text-[#A32020]">Parar Prévia</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#A32020]" aria-hidden="true" />
                    <span>Testar Voz</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VOICE_OPTIONS.map((option) => {
                const selected = draft.ttsVoice === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSelectVoice(option.id)}
                    className={`text-left px-3.5 py-2.5 rounded-md border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#181614] text-[#F8F5EF] border-[#181614]'
                        : 'bg-[#FBF9F5] text-[#181614] border-[#DFD7C8] hover:bg-[#EFEAE0]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{option.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 leading-snug ${
                        selected ? 'text-[#DCD4C8]' : 'text-[#6B6359]'
                      }`}
                    >
                      {option.timbre}
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label htmlFor="custom-guest-voice-style" className="block text-xs font-semibold text-[#3F3A34] mb-1.5">
                Direção de interpretação vocal (sotaque, ritmo, humor)
              </label>
              <input
                id="custom-guest-voice-style"
                type="text"
                value={draft.ttsStyle}
                onChange={(e) => setDraft((prev) => ({ ...prev, ttsStyle: e.target.value }))}
                placeholder="Ex.: Voz culta, calorosa, ritmo pausado com toques de ironia refinada."
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
              />
            </div>

            {voiceError && (
              <p role="alert" className="text-xs text-[#A32020] font-medium">
                {voiceError}
              </p>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="px-4 py-3 text-xs sm:text-sm text-[#8F2424] bg-[#FBEFEF] border border-[#E7C6C6] rounded-md"
            >
              {formError}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-[#E0D8CA] flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-medium text-[#524B42] hover:text-[#181614] hover:bg-[#EFEAE0] rounded-md transition-colors cursor-pointer min-h-[42px]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#181614] bg-[#EFEAE0] hover:bg-[#E2DACB] border border-[#CFC5B5] rounded-md transition-colors cursor-pointer min-h-[42px]"
            >
              Salvar na Lista
            </button>
            <button
              type="button"
              onClick={() => saveCandidate(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors cursor-pointer min-h-[42px]"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>Salvar e Entrevistar Agora</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
