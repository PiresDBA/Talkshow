import { Menu, Shuffle, X } from 'lucide-react';
import { useState } from 'react';

export type AppView = 'camarim' | 'estudio' | 'episodios';

interface TopBarProps {
  activeView: AppView;
  episodeCount: number;
  onNavigate: (view: AppView) => void;
  onJumpToGuide: () => void;
  onPickRandomGuest: () => void;
}

export function TopBar({
  activeView,
  episodeCount,
  onNavigate,
  onJumpToGuide,
  onPickRandomGuest,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinkClass = (isActive: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 cursor-pointer ${
      isActive
        ? 'text-[#181614] border-[#A32020]'
        : 'text-[#5C554C] border-transparent hover:text-[#181614] hover:border-[#C9C0B3]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#F8F5EF]/95 backdrop-blur-sm border-b border-[#E3DCCF]">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('camarim');
            setMobileMenuOpen(false);
          }}
          className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#181614] whitespace-nowrap shrink-0 cursor-pointer"
        >
          No Sofá da História
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-7"
        >
          <button
            type="button"
            onClick={() => onNavigate('camarim')}
            className={navLinkClass(activeView === 'camarim')}
          >
            Camarim
          </button>
          <button
            type="button"
            onClick={() => onNavigate('estudio')}
            className={navLinkClass(activeView === 'estudio')}
          >
            Estúdio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('episodios')}
            className={navLinkClass(activeView === 'episodios')}
          >
            Episódios{episodeCount > 0 ? ` (${episodeCount})` : ''}
          </button>
          <button
            type="button"
            onClick={onJumpToGuide}
            className={navLinkClass(false)}
          >
            Como Funciona
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onPickRandomGuest}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sortear Convidado</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-md text-[#181614] hover:bg-[#EBE5DA] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileMenuOpen && (
        <nav
          aria-label="Navegação móvel"
          className="md:hidden border-t border-[#E3DCCF] bg-[#F8F5EF] px-5 py-4 space-y-2"
        >
          <button
            type="button"
            onClick={() => {
              onNavigate('camarim');
              setMobileMenuOpen(false);
            }}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#181614] border-b border-[#EAE3D7]"
          >
            Camarim
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('estudio');
              setMobileMenuOpen(false);
            }}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#181614] border-b border-[#EAE3D7]"
          >
            Estúdio
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('episodios');
              setMobileMenuOpen(false);
            }}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#181614] border-b border-[#EAE3D7]"
          >
            Episódios{episodeCount > 0 ? ` (${episodeCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              onJumpToGuide();
              setMobileMenuOpen(false);
            }}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#181614] border-b border-[#EAE3D7]"
          >
            Como Funciona
          </button>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                onPickRandomGuest();
                setMobileMenuOpen(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] rounded-md transition-colors"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              <span>Sortear Convidado</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
