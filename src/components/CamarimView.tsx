import { ArrowRight, Mic, Search, Trash2, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CATEGORY_OPTIONS, STUDIO_HERO_IMAGE } from '../data/guests';
import type { GuestCategory, GuestProfile } from '../types/talkshow';
import { filterGuests } from '../utils/talkshow';
import { GuestPortrait } from './GuestPortrait';

interface CamarimViewProps {
  guests: GuestProfile[];
  onSelectGuest: (guest: GuestProfile) => void;
  onOpenCreateGuest: (prefillName?: string) => void;
  onDeleteCustomGuest: (guestId: string) => void;
}

export function CamarimView({
  guests,
  onSelectGuest,
  onOpenCreateGuest,
  onDeleteCustomGuest,
}: CamarimViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<GuestCategory>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const filteredGuests = useMemo(
    () => filterGuests(guests, selectedCategory, searchQuery),
    [guests, selectedCategory, searchQuery]
  );

  const featuredGuest = guests[0];

  return (
    <main className="max-w-[1280px] mx-auto px-5 sm:px-8 pb-20">
      {/* Editorial Talk Show Hero — 2-column balanced split */}
      <section className="pt-10 pb-14 lg:pt-14 lg:pb-16 border-b border-[#E0D8CA]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-1">
            <div>
              <p className="text-xs font-medium tracking-widest uppercase text-[#7A542E] mb-4">
                Talk Show & Podcast Histórico · Edição ao Vivo
              </p>

              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight text-[#181614] leading-[1.08] mb-5">
                Entreviste quem abalou a história — sem rodeios e no microfone.
              </h1>

              <p className="text-base sm:text-lg text-[#4B453D] leading-relaxed max-w-xl mb-8">
                Fale direto no microfone com gíria popular, aperte para tocar na ferida ou ligue o
                modo Podcast automático para só ouvir no celular. Quer entrevistar alguém fora da
                lista? Inclua qualquer personalidade com pesquisa automática e foto.
              </p>
            </div>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onSelectGuest(featuredGuest)}
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors cursor-pointer min-h-[44px]"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Abrir Estúdio com {featuredGuest.shortName}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenCreateGuest()}
                  className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#181614] bg-[#EFEAE0] hover:bg-[#181614] hover:text-[#F8F5EF] border border-[#CFC5B5] rounded-md transition-colors cursor-pointer min-h-[44px]"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Incluir Convidado</span>
                </button>

                <a
                  href="#elenco-camarim"
                  className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-[#181614] hover:text-[#A32020] transition-colors whitespace-nowrap"
                >
                  <span>Explorar os {guests.length} convidados</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B6359] pt-2 border-t border-[#E6DFD3]">
                <span className="tabular-nums">{guests.length} personalidades no elenco</span>
                <span aria-hidden="true">·</span>
                <span>Pesquisa e foto automática</span>
                <span aria-hidden="true">·</span>
                <span>Modo Podcast automático</span>
                <span aria-hidden="true">·</span>
                <span>Exportar em vídeo 9:16 e 16:9</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <figure className="w-full flex flex-col">
              <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:h-full min-h-[260px] rounded-md overflow-hidden bg-[#1D1A18] border border-[#DED6C7]">
                {!heroImgFailed ? (
                  <img
                    src={STUDIO_HERO_IMAGE}
                    alt="Estúdio do programa No Sofá da História com duas poltronas de couro e microfone clássico"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-[#F5EFE6]">
                    <Mic className="w-10 h-10 mb-3 text-[#C99B58]" aria-hidden="true" />
                    <p className="font-serif text-2xl">Estúdio No Sofá da História</p>
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
                />
                <figcaption className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between text-xs text-[#F5EFE6]/90">
                  <span className="font-serif italic">
                    Estúdio Principal — Poltrona do Convidado pronta para gravação
                  </span>
                  <span className="font-mono text-[11px] text-[#E6C48D] hidden sm:inline">
                    Palco 01
                  </span>
                </figcaption>
              </div>
            </figure>
          </div>
        </div>
      </section>

      {/* Camarim — Filterable & Searchable Guest Lineup */}
      <section id="elenco-camarim" className="py-14">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-xs font-medium tracking-widest uppercase text-[#7A542E] mb-2">
              Camarim da Temporada
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#181614] tracking-tight">
              Escolha quem senta no sofá hoje
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
            <div className="w-full sm:w-72">
              <label htmlFor="guest-search" className="sr-only">
                Buscar convidado por nome, época ou área
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#787066] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="guest-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar convidado, época ou tema..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FBF9F5] text-[#181614] placeholder:text-[#8A8175] border border-[#D9D0C1] rounded-md focus:outline-none focus:border-[#A32020] min-h-[44px]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenCreateGuest(searchQuery)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F8F5EF] bg-[#181614] hover:bg-[#A32020] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Incluir Novo Convidado</span>
            </button>
          </div>
        </div>

        {/* Interactive Category Segmented Filter Bar */}
        <div
          role="tablist"
          aria-label="Filtrar convidados por categoria"
          className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EFEAE0] rounded-lg border border-[#E2DACB] mb-10"
        >
          {CATEGORY_OPTIONS.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                  active
                    ? 'bg-[#181614] text-[#F8F5EF]'
                    : 'text-[#524B42] hover:text-[#181614] hover:bg-[#E6DFD2]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Editorial Notice when viewing Lado Sombrio */}
        {selectedCategory === 'sombrio' && (
          <div className="mb-8 px-5 py-4 bg-[#EFEAE0] border border-[#D8CFC0] rounded-md text-sm text-[#3F3A34] leading-relaxed">
            <strong className="font-semibold text-[#181614]">Nota da Produção:</strong> O quadro{' '}
            <em>Lado Sombrio</em> confronta diretamente figuras autoritárias com perguntas incisivas
            e fatos históricos documentados — sem respostas evasivas e com bloqueio estrito contra
            apologia ou discurso de ódio.
          </div>
        )}

        {/* Guest Grid */}
        {filteredGuests.length === 0 ? (
          <div className="py-16 px-6 text-center border border-[#E2DACB] rounded-md bg-[#FBF9F5]">
            <p className="font-serif text-2xl text-[#181614] mb-2">
              {searchQuery.trim()
                ? `"${searchQuery.trim()}" ainda não está na lista do camarim`
                : 'Nenhum convidado encontrado nesta categoria'}
            </p>
            <p className="text-sm text-[#6B6359] mb-6 max-w-md mx-auto">
              Você pode incluir qualquer personalidade agora mesmo: o programa pesquisa a biografia,
              busca a foto automaticamente e coloca no elenco para entrevistar.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('todos');
                  setSearchQuery('');
                }}
                className="px-4 py-2.5 text-sm font-medium text-[#181614] border border-[#CFC5B5] hover:bg-[#EFEAE0] rounded-md transition-colors cursor-pointer min-h-[44px]"
              >
                Mostrar todos os convidados
              </button>
              <button
                type="button"
                onClick={() => onOpenCreateGuest(searchQuery)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors cursor-pointer min-h-[44px]"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {searchQuery.trim()
                    ? `Pesquisar e Incluir "${searchQuery.trim()}"`
                    : 'Incluir Novo Convidado'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div
            data-testid="guest-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-10"
          >
            {filteredGuests.map((guest) => (
              <article
                key={guest.id}
                className="group flex flex-col bg-[#FBF9F5] border border-[#E2DACB] rounded-md overflow-hidden transition-colors hover:border-[#C7BCA8]"
              >
                <GuestPortrait
                  guest={guest}
                  size="card"
                  className="w-full aspect-[4/3] border-b border-[#E6DFD3]"
                />

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#6F665C] mb-2">
                      <span className={guest.isDarkFigure ? 'text-[#8F2424] font-medium' : ''}>
                        {guest.categoryLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] tabular-nums">{guest.era}</span>
                      {guest.isCustom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#7A542E] font-medium">Seu Elenco</span>
                        </>
                      )}
                    </div>

                    <h3 className="font-serif text-2xl font-semibold text-[#181614] leading-snug mb-1">
                      {guest.name}
                    </h3>

                    <p className="text-xs font-medium text-[#7A542E] mb-3">
                      {guest.title} — {guest.origin}
                    </p>

                    <p className="text-sm text-[#4B453D] leading-relaxed mb-4">
                      {guest.summary}
                    </p>

                    <p className="text-xs text-[#3A352F] leading-relaxed mb-5 pt-3 border-t border-[#ECE6DA]">
                      <span className="font-semibold text-[#7A542E]">Tema da entrevista:</span>{' '}
                      {guest.mainTheme}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EAE3D7] flex items-center justify-between gap-2">
                    {guest.isCustom ? (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomGuest(guest.id)}
                        aria-label={`Remover ${guest.name} do elenco`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#787066] hover:text-[#A32020] hover:bg-[#FBEFEF] rounded-md transition-colors cursor-pointer min-h-[38px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remover</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#8A8175]">Voz neural · {guest.ttsVoice}</span>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectGuest(guest)}
                      aria-label={`Entrevistar ${guest.name}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F8F5EF] bg-[#181614] hover:bg-[#A32020] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                    >
                      <span>Entrevistar</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}

            {/* Dedicated Add Any New Candidate Card inside the Grid */}
            <article className="flex flex-col justify-between bg-[#F3EFE6] border border-dashed border-[#C7BCA8] rounded-md p-6 min-h-[340px]">
              <div>
                <div className="w-12 h-12 rounded-md bg-[#181614] text-[#F8F5EF] flex items-center justify-center mb-5">
                  <UserPlus className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-xs font-medium tracking-widest uppercase text-[#7A542E] mb-2">
                  Elenco Aberto
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#181614] leading-snug mb-2">
                  Quer entrevistar alguém que não está na lista?
                </h3>
                <p className="text-sm text-[#4B453D] leading-relaxed">
                  Digite o nome de qualquer personalidade — histórica ou atual. O programa pesquisa
                  a biografia na web, busca a foto automaticamente, configura a voz e adiciona ao
                  seu camarim.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenCreateGuest()}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors cursor-pointer min-h-[44px]"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Incluir Novo Convidado</span>
              </button>
            </article>
          </div>
        )}
      </section>

      {/* Editorial "Como Funciona" Strip */}
      <section id="como-funciona" className="pt-14 border-t border-[#E0D8CA]">
        <div className="mb-8">
          <p className="text-xs font-medium tracking-widest uppercase text-[#7A542E] mb-2">
            Bastidores do Formato
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#181614]">
            Como funciona o programa
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="pt-4 border-t border-[#D6CCBC]">
            <h3 className="font-serif text-xl font-semibold text-[#181614] mb-2">
              01. Fale no microfone e toque na ferida
            </h3>
            <p className="text-sm text-[#4B453D] leading-relaxed">
              Pergunte falando direto no microfone ou use <em>Esquentar Pergunta</em> para deixar
              qualquer questão mais quente e sem rodeios. Os convidados respondem de frente, com
              fatos reais e sem fugir da raia.
            </p>
          </div>

          <div className="pt-4 border-t border-[#D6CCBC]">
            <h3 className="font-serif text-xl font-semibold text-[#181614] mb-2">
              02. Modo Podcast para só ouvir no celular
            </h3>
            <p className="text-sm text-[#4B453D] leading-relaxed">
              Não quer digitar? Ative o <em>Modo Podcast</em> e o programa cria perguntas e
              respostas automaticamente com duas vozes sintetizadas — apresentador popular e
              convidado histórico — tocando sem pausa.
            </p>
          </div>

          <div className="pt-4 border-t border-[#D6CCBC]">
            <h3 className="font-serif text-xl font-semibold text-[#181614] mb-2">
              03. Exporte em vídeo e crie novas lendas
            </h3>
            <p className="text-sm text-[#4B453D] leading-relaxed">
              Transforme qualquer entrevista em vídeo vertical 9:16 ou horizontal 16:9 com áudio,
              onda sonora e legendas para postar — e adicione novas figuras históricas com timbre
              vocal personalizado no Camarim.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

