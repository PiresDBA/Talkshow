import { useEffect, useMemo, useRef, useState } from 'react';
import { CamarimView } from './components/CamarimView';
import { CreateGuestModal } from './components/CreateGuestModal';
import { EpisodesView } from './components/EpisodesView';
import { StudioView } from './components/StudioView';
import { type AppView, TopBar } from './components/TopBar';
import { VideoExportModal } from './components/VideoExportModal';
import { GUESTS } from './data/guests';
import type {
  EpisodeRecord,
  GuestProfile,
  InterviewMessage,
  SlangMode,
  StudioDirectionSettings,
} from './types/talkshow';
import {
  DEFAULT_STUDIO_DIRECTION,
  createEpisodeRecord,
  createInitialMessages,
} from './utils/talkshow';

const EPISODES_STORAGE_KEY = 'nosofadahistoria:episodes:v1';
const CUSTOM_GUESTS_STORAGE_KEY = 'nosofadahistoria:custom-guests:v1';
const DIRECTION_STORAGE_KEY = 'nosofadahistoria:direction:v1';

function loadSavedEpisodes(): EpisodeRecord[] {
  try {
    const raw = window.localStorage.getItem(EPISODES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as EpisodeRecord[]) : [];
  } catch {
    return [];
  }
}

function loadCustomGuests(): GuestProfile[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_GUESTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GuestProfile[]) : [];
  } catch {
    return [];
  }
}

function loadDirectionSettings(): StudioDirectionSettings {
  try {
    const raw = window.localStorage.getItem(DIRECTION_STORAGE_KEY);
    if (!raw) return DEFAULT_STUDIO_DIRECTION;
    const parsed = JSON.parse(raw) as Partial<StudioDirectionSettings>;
    return {
      negativePrompt: typeof parsed.negativePrompt === 'string' ? parsed.negativePrompt : '',
      hostPersona:
        typeof parsed.hostPersona === 'string' && parsed.hostPersona.trim()
          ? parsed.hostPersona
          : DEFAULT_STUDIO_DIRECTION.hostPersona,
      strictEraAccuracy: parsed.strictEraAccuracy !== false,
    };
  } catch {
    return DEFAULT_STUDIO_DIRECTION;
  }
}

interface VideoExportTarget {
  guest: GuestProfile;
  messages: InterviewMessage[];
  title: string;
}

export default function App() {
  const [customGuests, setCustomGuests] = useState<GuestProfile[]>(loadCustomGuests);
  const allGuests = useMemo(() => [...customGuests, ...GUESTS], [customGuests]);

  const [activeView, setActiveView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('guest')) {
      return 'estudio';
    }
    return 'camarim';
  });

  const [activeGuestId, setActiveGuestId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const paramGuest = params.get('guest');
    if (paramGuest && [...loadCustomGuests(), ...GUESTS].some((g) => g.id === paramGuest)) {
      return paramGuest;
    }
    return GUESTS[0].id;
  });

  const [slangMode, setSlangMode] = useState<SlangMode>('polemica');
  const [direction, setDirection] = useState<StudioDirectionSettings>(loadDirectionSettings);
  const [conversations, setConversations] = useState<Record<string, InterviewMessage[]>>(() => ({
    [GUESTS[0].id]: createInitialMessages(GUESTS[0]),
  }));
  const [episodes, setEpisodes] = useState<EpisodeRecord[]>(loadSavedEpisodes);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalInitialName, setCreateModalInitialName] = useState('');
  const [videoExportTarget, setVideoExportTarget] = useState<VideoExportTarget | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    try {
      window.localStorage.setItem(EPISODES_STORAGE_KEY, JSON.stringify(episodes));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [episodes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_GUESTS_STORAGE_KEY, JSON.stringify(customGuests));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [customGuests]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DIRECTION_STORAGE_KEY, JSON.stringify(direction));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [direction]);

  const activeGuest = allGuests.find((g) => g.id === activeGuestId) ?? GUESTS[0];
  const activeMessages = conversations[activeGuest.id] ?? createInitialMessages(activeGuest);

  const ensureConversation = (guest: GuestProfile) => {
    setConversations((prev) => {
      if (prev[guest.id]) return prev;
      return {
        ...prev,
        [guest.id]: createInitialMessages(guest),
      };
    });
  };

  const handleSelectGuest = (guest: GuestProfile) => {
    ensureConversation(guest);
    setActiveGuestId(guest.id);
    setActiveView('estudio');
    window.scrollTo(0, 0);
  };

  const handlePickRandomGuest = () => {
    const candidates = allGuests.filter((g) => g.id !== activeGuestId);
    const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? allGuests[0];
    handleSelectGuest(picked);
  };

  const handleJumpToGuide = () => {
    setActiveView('camarim');
    window.setTimeout(() => {
      document.getElementById('como-funciona')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleOpenCreateGuest = (prefillName?: string) => {
    setCreateModalInitialName(typeof prefillName === 'string' ? prefillName.trim() : '');
    setCreateModalOpen(true);
  };

  const handleCreateCustomGuest = (guest: GuestProfile, openInStudio = false) => {
    setCustomGuests((prev) => [guest, ...prev]);
    setConversations((prev) => ({
      ...prev,
      [guest.id]: createInitialMessages(guest),
    }));
    if (openInStudio) {
      setActiveGuestId(guest.id);
      setActiveView('estudio');
      window.scrollTo(0, 0);
    }
  };

  const handleDeleteCustomGuest = (guestId: string) => {
    setCustomGuests((prev) => prev.filter((g) => g.id !== guestId));
    if (activeGuestId === guestId) {
      setActiveGuestId(GUESTS[0].id);
    }
  };

  const handleUpdateMessages = (
    updater: (prev: InterviewMessage[]) => InterviewMessage[]
  ) => {
    setConversations((prev) => {
      const current = prev[activeGuest.id] ?? createInitialMessages(activeGuest);
      return {
        ...prev,
        [activeGuest.id]: updater(current),
      };
    });
  };

  const handleResetConversation = () => {
    setConversations((prev) => ({
      ...prev,
      [activeGuest.id]: createInitialMessages(activeGuest),
    }));
  };

  const handleSaveEpisode = () => {
    const record = createEpisodeRecord(activeGuest, activeMessages);
    setEpisodes((prev) => [record, ...prev]);
  };

  const handleResumeEpisode = (episode: EpisodeRecord) => {
    const guest = allGuests.find((g) => g.id === episode.guestId) ?? GUESTS[0];
    setConversations((prev) => ({
      ...prev,
      [guest.id]: episode.messages,
    }));
    setActiveGuestId(guest.id);
    setActiveView('estudio');
    window.scrollTo(0, 0);
  };

  const handleExportEpisodeVideo = (episode: EpisodeRecord) => {
    const guest = allGuests.find((g) => g.id === episode.guestId) ?? GUESTS[0];
    setVideoExportTarget({
      guest,
      messages: episode.messages,
      title: `Entrevista com ${episode.guestName}`,
    });
  };

  const handleDeleteEpisode = (episodeId: string) => {
    setEpisodes((prev) => prev.filter((ep) => ep.id !== episodeId));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5EF] text-[#181614]">
      <TopBar
        activeView={activeView}
        episodeCount={episodes.length}
        onNavigate={(view) => {
          if (view === 'estudio') ensureConversation(activeGuest);
          setActiveView(view);
          window.scrollTo(0, 0);
        }}
        onJumpToGuide={handleJumpToGuide}
        onPickRandomGuest={handlePickRandomGuest}
      />

      <div className="flex-1">
        {activeView === 'camarim' && (
          <CamarimView
            guests={allGuests}
            onSelectGuest={handleSelectGuest}
            onOpenCreateGuest={handleOpenCreateGuest}
            onDeleteCustomGuest={handleDeleteCustomGuest}
          />
        )}

        {activeView === 'estudio' && (
          <StudioView
            guest={activeGuest}
            messages={activeMessages}
            slangMode={slangMode}
            direction={direction}
            audioCache={audioCacheRef.current}
            onChangeSlangMode={setSlangMode}
            onChangeDirection={setDirection}
            onUpdateMessages={handleUpdateMessages}
            onResetConversation={handleResetConversation}
            onSaveEpisode={handleSaveEpisode}
            onOpenVideoExport={(suggestedTitle) =>
              setVideoExportTarget({
                guest: activeGuest,
                messages: activeMessages,
                title: suggestedTitle || `Entrevista com ${activeGuest.name}`,
              })
            }
            onBackToCamarim={() => {
              setActiveView('camarim');
              window.scrollTo(0, 0);
            }}
          />
        )}

        {activeView === 'episodios' && (
          <EpisodesView
            episodes={episodes}
            onResumeEpisode={handleResumeEpisode}
            onExportVideo={handleExportEpisodeVideo}
            onDeleteEpisode={handleDeleteEpisode}
            onGoToCamarim={() => {
              setActiveView('camarim');
              window.scrollTo(0, 0);
            }}
          />
        )}
      </div>

      <footer className="border-t border-[#E0D8CA] bg-[#F3EFE6]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#6B6359]">
          <p className="font-serif text-sm text-[#181614]">No Sofá da História</p>
          <p>
            Talk show e podcast interativo de entrevistas históricas com voz neural e exportação em vídeo.
          </p>
        </div>
      </footer>

      <CreateGuestModal
        open={createModalOpen}
        initialName={createModalInitialName}
        onClose={() => {
          setCreateModalOpen(false);
          setCreateModalInitialName('');
        }}
        onCreateGuest={handleCreateCustomGuest}
      />

      {videoExportTarget && (
        <VideoExportModal
          open={Boolean(videoExportTarget)}
          guest={videoExportTarget.guest}
          messages={videoExportTarget.messages}
          defaultTitle={videoExportTarget.title}
          audioCache={audioCacheRef.current}
          onClose={() => setVideoExportTarget(null)}
        />
      )}
    </div>
  );
}


