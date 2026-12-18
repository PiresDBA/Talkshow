import { ArrowRight, ChevronDown, ChevronUp, Film, Mic, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { EpisodeRecord } from '../types/talkshow';
import { formatEpisodeDate } from '../utils/talkshow';

interface EpisodesViewProps {
  episodes: EpisodeRecord[];
  onResumeEpisode: (episode: EpisodeRecord) => void;
  onExportVideo: (episode: EpisodeRecord) => void;
  onDeleteEpisode: (episodeId: string) => void;
  onGoToCamarim: () => void;
}

export function EpisodesView({
  episodes,
  onResumeEpisode,
  onExportVideo,
  onDeleteEpisode,
  onGoToCamarim,
}: EpisodesViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <main className="max-w-[1040px] mx-auto px-5 sm:px-8 pt-10 pb-20">
      <div className="pb-8 border-b border-[#E0D8CA] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-widest uppercase text-[#7A542E] mb-2">
            Acervo do Programa
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#181614]">
            Episódios Gravados
          </h1>
        </div>

        <p className="text-xs text-[#6B6359] tabular-nums">
          {episodes.length}{' '}
          {episodes.length === 1 ? 'entrevista salva neste navegador' : 'entrevistas salvas neste navegador'}
        </p>
      </div>

      {episodes.length === 0 ? (
        <section className="mt-10 py-16 px-6 text-center bg-[#FBF9F5] border border-[#E2DACB] rounded-md">
          <Mic className="w-8 h-8 text-[#7A542E] mx-auto mb-3" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-semibold text-[#181614] mb-2">
            Nenhum episódio gravado ainda
          </h2>
          <p className="text-sm text-[#5C554C] max-w-md mx-auto leading-relaxed mb-6">
            Escolha qualquer figura histórica no Camarim, mande suas perguntas no estúdio ou gere
            um podcast e clique em <strong>Salvar Episódio</strong> para montar sua coleção.
          </p>
          <button
            type="button"
            onClick={onGoToCamarim}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors cursor-pointer min-h-[44px]"
          >
            <span>Escolher Convidado no Camarim</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </section>
      ) : (
        <div className="mt-8 divide-y divide-[#E0D8CA] border-b border-[#E0D8CA]">
          {episodes.map((episode) => {
            const isExpanded = expandedId === episode.id;
            const questionCount = episode.messages.filter((m) => m.role === 'host').length;

            return (
              <article key={episode.id} className="py-6">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6B6359] mb-1.5">
                      <span>{episode.guestTitle}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] tabular-nums">{episode.guestEra}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatEpisodeDate(episode.savedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {questionCount} {questionCount === 1 ? 'pergunta' : 'perguntas'}
                      </span>
                    </div>

                    <h2 className="font-serif text-2xl font-semibold text-[#181614] mb-2">
                      {episode.guestName}
                    </h2>

                    <p className="text-sm text-[#4B453D] leading-relaxed max-w-2xl">
                      “{episode.headline}”
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onResumeEpisode(episode)}
                      aria-label={`Retomar entrevista com ${episode.guestName}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F8F5EF] bg-[#181614] hover:bg-[#A32020] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
                    >
                      <span>Retomar no Estúdio</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onExportVideo(episode)}
                      aria-label={`Gerar vídeo da entrevista com ${episode.guestName}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#181614] bg-[#EFEAE0] border border-[#D4C9B8] hover:bg-[#E4DCCE] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
                    >
                      <Film className="w-3.5 h-3.5 text-[#A32020]" aria-hidden="true" />
                      <span>Gerar Vídeo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : episode.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#3F3A34] bg-[#FBF9F5] border border-[#D8CFC0] hover:bg-[#EFEAE0] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
                    >
                      <span>{isExpanded ? 'Ocultar' : 'Transcrição'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteEpisode(episode.id)}
                      aria-label={`Excluir episódio com ${episode.guestName}`}
                      className="inline-flex items-center justify-center w-10 h-10 text-[#787066] hover:text-[#A32020] hover:bg-[#FBEFEF] rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-5 pt-5 border-t border-[#EAE3D7] space-y-4 max-w-3xl">
                    {episode.messages.map((msg) => (
                      <div key={msg.id} className="text-sm leading-relaxed">
                        <p className="text-xs font-semibold text-[#7A542E] mb-1">
                          {msg.role === 'host' ? 'Você (Apresentador)' : episode.guestName}
                        </p>
                        <p className="text-[#2D2925] whitespace-pre-line">{msg.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

