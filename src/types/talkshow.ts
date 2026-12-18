export type GuestCategory =
  | 'todos'
  | 'genios'
  | 'realeza'
  | 'artes'
  | 'brasil_fe'
  | 'sombrio';

export type SlangMode = 'popular' | 'nerd' | 'polemica';

export type TtsVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export type EmblemKind =
  | 'atom'
  | 'wing'
  | 'crown'
  | 'compass'
  | 'telescope'
  | 'column'
  | 'lance'
  | 'olive'
  | 'carpentry'
  | 'violin'
  | 'seagull'
  | 'rose'
  | 'archive';

export interface GuestResearchSource {
  title: string;
  url: string;
}

export interface GuestProfile {
  id: string;
  name: string;
  shortName: string;
  title: string;
  era: string;
  origin: string;
  category: Exclude<GuestCategory, 'todos'>;
  categoryLabel: string;
  portraitUrl?: string;
  portraitCropClass?: string;
  monogram: string;
  emblem: EmblemKind;
  archivalTone: {
    bg: string;
    ink: string;
    accent: string;
  };
  summary: string;
  mainTheme: string;
  intellectualStyle: string;
  personaDirective: string;
  openingLine: string;
  openingAudienceCue: string;
  starterQuestions: string[];
  ttsVoice: TtsVoice;
  ttsStyle: string;
  isDarkFigure?: boolean;
  editorialNote?: string;
  isCustom?: boolean;
  researchSources?: GuestResearchSource[];
}

export interface CustomGuestDraft {
  name: string;
  title: string;
  era: string;
  origin: string;
  category: Exclude<GuestCategory, 'todos'>;
  summary: string;
  mainTheme: string;
  intellectualStyle: string;
  personaDirective: string;
  openingLine: string;
  openingAudienceCue: string;
  starterQuestions: string[];
  ttsVoice: TtsVoice;
  ttsStyle: string;
  portraitUrl?: string;
  isDarkFigure?: boolean;
  editorialNote?: string;
  researchSources?: GuestResearchSource[];
}

export interface InterviewMessage {
  id: string;
  role: 'host' | 'guest';
  text: string;
  audienceCue?: string | null;
  emotion?: string | null;
  timestamp: string;
}

export interface EpisodeRecord {
  id: string;
  guestId: string;
  guestName: string;
  guestTitle: string;
  guestEra: string;
  savedAt: string;
  headline: string;
  messages: InterviewMessage[];
}

export interface StudioDirectionSettings {
  negativePrompt: string;
  hostPersona: string;
  strictEraAccuracy: boolean;
}

export type VideoFormat = 'vertical' | 'horizontal';

