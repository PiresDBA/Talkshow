import {
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GuestProfile, InterviewMessage, VideoFormat } from '../types/talkshow';
import { readApiJson } from '../utils/talkshow';
import {
  type VideoExportProgress,
  type VideoExportResult,
  drawVideoPreviewFrame,
  renderInterviewVideo,
} from '../utils/videoExporter';

interface VideoExportModalProps {
  open: boolean;
  guest: GuestProfile;
  messages: InterviewMessage[];
  defaultTitle?: string;
  audioCache: Map<string, string>;
  onClose: () => void;
}

export function VideoExportModal({
  open,
  guest,
  messages,
  defaultTitle,
  audioCache,
  onClose,
}: VideoExportModalProps) {
  const [title, setTitle] = useState(defaultTitle || `Entrevista com ${guest.name}`);
  const [format, setFormat] = useState<VideoFormat>('vertical');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<VideoExportProgress | null>(null);
  const [result, setResult] = useState<VideoExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(defaultTitle || `Entrevista com ${guest.name}`);
      setError(null);
      setProgress(null);
      setResult((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return null;
      });
    } else {
      abortControllerRef.current?.abort();
      setIsExporting(false);
    }
  }, [open, guest.name, defaultTitle]);

  // Draw live visual preview frame whenever modal opens, format changes, or title changes
  useEffect(() => {
    if (!open || isExporting || result || !previewCanvasRef.current) return;
    void drawVideoPreviewFrame(previewCanvasRef.current, {
      guest,
      title: title.trim() || `Entrevista com ${guest.name}`,
      messages,
      format,
    });
  }, [open, isExporting, result, guest, title, messages, format]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isExporting, onClose]);

  if (!open) return null;

  const validMessages = messages.filter((m) => m.text.trim().length > 0);
  const hasHostQuestion = validMessages.some((m) => m.role === 'host');

  const fetchTtsDataUrl = async (msg: InterviewMessage): Promise<string> => {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: msg.text,
        guestId: guest.id,
        guest: guest.isCustom ? guest : undefined,
        speakerRole: msg.role,
        emotion: msg.emotion || undefined,
      }),
    });
    const data = await readApiJson<{
      audioBase64?: string;
      mimeType?: string;
      error?: string;
    }>(response);
    if (!response.ok || !data.audioBase64) {
      throw new Error(data.error || 'Falha ao gerar áudio para o vídeo.');
    }
    return `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
  };

  const handleStartExport = async () => {
    if (isExporting) return;
    setError(null);
    if (result?.url) {
      URL.revokeObjectURL(result.url);
      setResult(null);
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsExporting(true);
    setProgress({
      phase: 'audio',
      percent: 4,
      label: 'Iniciando estúdio de gravação de videocast…',
    });

    try {
      const exported = await renderInterviewVideo({
        guest,
        title: title.trim() || `Entrevista com ${guest.name}`,
        messages: validMessages,
        format,
        playbackSpeed: 1.15,
        canvas: previewCanvasRef.current,
        audioCache,
        fetchTtsDataUrl,
        onProgress: setProgress,
        signal: controller.signal,
      });
      setResult(exported);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o vídeo agora.');
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortControllerRef.current?.abort();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-export-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181614]/70 p-4 sm:p-6 overflow-y-auto"
    >
      <div className="relative w-full max-w-3xl bg-[#F8F5EF] border border-[#D8CFC0] rounded-md shadow-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E0D8CA] flex items-start justify-between gap-4 bg-[#F3EFE6]">
          <div>
            <p className="text-xs font-medium tracking-widest uppercase text-[#7A542E] mb-1">
              Estúdio de Videocast · Renderizado no Navegador
            </p>
            <h2
              id="video-export-title"
              className="font-serif text-2xl font-semibold text-[#181614]"
            >
              Exportar Entrevista em Vídeo (.webm)
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isExporting) handleCancelExport();
              onClose();
            }}
            aria-label="Fechar janela de exportação de vídeo"
            className="inline-flex items-center justify-center w-9 h-9 rounded-md text-[#5C554C] hover:text-[#181614] hover:bg-[#E7E0D3] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Clear plain explanation of what this generates & what tools it uses */}
          <div className="px-4 py-3 bg-[#EFEAE0] border border-[#DED4C2] rounded-md text-xs text-[#3F3A34] leading-relaxed">
            <strong className="font-semibold text-[#181614]">Como o vídeo é criado:</strong> O app
            gera um <strong>videocast completo (.webm)</strong> direto no seu navegador combinando
            as vozes neurais sintetizadas do Apresentador e de {guest.shortName}, o retrato com
            animação reativa à voz, ondas sonoras ao vivo e legendas sincronizadas — pronto para
            baixar e postar no Reels, TikTok, Shorts ou YouTube.
          </div>

          {!hasHostQuestion && (
            <div className="px-4 py-2.5 bg-[#FBF4E4] border border-[#E5D3AC] rounded-md text-xs text-[#6B4A1B]">
              <strong>Dica:</strong> Você ainda tem só a fala de abertura de {guest.shortName}. Pode
              testar a geração agora mesmo ou fazer perguntas (ou rodar o Modo Podcast) para incluir
              o bate-papo completo com duas vozes!
            </div>
          )}

          {/* Two-column layout: Settings on Left + Live Stage Preview on Right */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-6 space-y-4">
              <div>
                <label
                  htmlFor="video-title-input"
                  className="block text-xs font-semibold text-[#3F3A34] mb-1.5"
                >
                  Título exibido no topo do vídeo
                </label>
                <input
                  id="video-title-input"
                  type="text"
                  value={title}
                  disabled={isExporting}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`Entrevista com ${guest.name}`}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] text-[#181614] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] disabled:opacity-60 min-h-[42px]"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-[#3F3A34] mb-2">
                  Formato para redes sociais
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => setFormat('vertical')}
                    className={`w-full flex items-start gap-3 text-left px-3.5 py-3 rounded-md border transition-colors cursor-pointer disabled:opacity-60 ${
                      format === 'vertical'
                        ? 'bg-[#181614] text-[#F8F5EF] border-[#181614]'
                        : 'bg-[#FBF9F5] text-[#181614] border-[#DFD7C8] hover:bg-[#EFEAE0]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold">Vertical 9:16 · Reels / TikTok / Shorts</div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          format === 'vertical' ? 'text-[#DCD4C8]' : 'text-[#6B6359]'
                        }`}
                      >
                        720×1280 com retrato em destaque, onda sonora e legendas grandes.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => setFormat('horizontal')}
                    className={`w-full flex items-start gap-3 text-left px-3.5 py-3 rounded-md border transition-colors cursor-pointer disabled:opacity-60 ${
                      format === 'horizontal'
                        ? 'bg-[#181614] text-[#F8F5EF] border-[#181614]'
                        : 'bg-[#FBF9F5] text-[#181614] border-[#DFD7C8] hover:bg-[#EFEAE0]'
                    }`}
                  >
                    <Monitor className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold">Horizontal 16:9 · YouTube / Podcast</div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          format === 'horizontal' ? 'text-[#DCD4C8]' : 'text-[#6B6359]'
                        }`}
                      >
                        1280×720 estilo videocast com tela dividida e legendas sincronizadas.
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="text-xs text-[#6B6359] pt-2 border-t border-[#E6DFD3]">
                <span className="font-semibold text-[#181614]">{guest.name}</span>
                {' · '}
                <span className="tabular-nums">
                  {validMessages.length}{' '}
                  {validMessages.length === 1 ? 'fala na gravação' : 'falas na gravação'}
                </span>
              </div>
            </div>

            {/* Always-Visible Live Canvas Preview / Finished Video Player */}
            <div className="md:col-span-6">
              <div className="p-3.5 bg-[#181614] rounded-md border border-[#3B342D] flex flex-col items-center gap-3">
                <p className="w-full text-[11px] uppercase tracking-wider text-[#D5B071] font-medium flex items-center justify-between">
                  <span>
                    {isExporting
                      ? 'Gravando ao vivo…'
                      : result
                        ? 'Vídeo pronto para assistir'
                        : 'Prévia do visual do vídeo'}
                  </span>
                  <span className="font-mono text-[#DCD4C8]">
                    {format === 'vertical' ? '9:16' : '16:9'}
                  </span>
                </p>

                {result && !isExporting ? (
                  <video
                    data-testid="exported-video-player"
                    src={result.url}
                    controls
                    playsInline
                    className={`rounded bg-black border border-[#4E453B] ${
                      format === 'vertical' ? 'max-h-[320px]' : 'w-full aspect-video'
                    }`}
                  />
                ) : (
                  <canvas
                    ref={previewCanvasRef}
                    data-testid="video-preview-canvas"
                    className={
                      format === 'vertical'
                        ? 'w-full max-w-[190px] aspect-[9/16] rounded border border-[#4E453B]'
                        : 'w-full aspect-video rounded border border-[#4E453B]'
                    }
                  />
                )}

                {isExporting && progress && (
                  <div className="w-full space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#F5EFE6] gap-2">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D5B071] shrink-0" aria-hidden="true" />
                        <span className="truncate">{progress.label}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#D5B071] shrink-0">
                        {progress.percent}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#332D27] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#A32020] transition-all duration-300"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {result && !isExporting && (
                  <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8EE0A6]">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Pronto ({result.durationSec}s)</span>
                    </span>
                    <a
                      href={result.url}
                      download={result.filename}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Baixar Vídeo (.webm)</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="px-4 py-3 text-xs sm:text-sm text-[#8F2424] bg-[#FBEFEF] border border-[#E7C6C6] rounded-md"
            >
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E0D8CA] bg-[#F3EFE6] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#6B6359]">
            Renderização: Vozes Neurais + HTML5 Canvas + Web Audio + MediaRecorder (100% no navegador).
          </p>

          <div className="flex items-center gap-2.5">
            {isExporting ? (
              <button
                type="button"
                onClick={handleCancelExport}
                className="px-4 py-2 text-xs font-semibold text-[#8F2424] bg-[#FBEFEF] border border-[#E7C6C6] hover:bg-[#F6DFDF] rounded-md transition-colors cursor-pointer min-h-[40px]"
              >
                Cancelar Gravação
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#524B42] hover:text-[#181614] hover:bg-[#E7E0D3] rounded-md transition-colors cursor-pointer min-h-[40px]"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartExport()}
                  disabled={validMessages.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                >
                  <Film className="w-4 h-4" aria-hidden="true" />
                  <span>{result ? 'Gerar Novamente' : 'Gerar Vídeo Agora'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
