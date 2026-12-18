import { useState } from 'react';
import type { EmblemKind, GuestProfile } from '../types/talkshow';

interface GuestPortraitProps {
  guest: GuestProfile;
  size?: 'card' | 'stage' | 'avatar';
  className?: string;
}

function ArchivalEmblem({ kind, color }: { kind: EmblemKind; color: string }) {
  const strokeProps = {
    stroke: color,
    strokeWidth: 1.4,
    fill: 'none',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (kind) {
    case 'atom':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <ellipse cx="24" cy="24" rx="18" ry="7" {...strokeProps} />
          <ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(60 24 24)" {...strokeProps} />
          <ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(120 24 24)" {...strokeProps} />
          <circle cx="24" cy="24" r="2.6" fill={color} />
        </svg>
      );
    case 'wing':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M8 30C15 16 28 11 40 12C35 19 31 24 21 27" {...strokeProps} />
          <path d="M12 34C20 26 28 24 36 24" {...strokeProps} />
          <path d="M16 38C22 33 27 32 32 32" {...strokeProps} />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M9 33L12 16L20 24L24 13L28 24L36 16L39 33H9Z" {...strokeProps} />
          <line x1="9" y1="37" x2="39" y2="37" {...strokeProps} />
        </svg>
      );
    case 'compass':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <circle cx="24" cy="12" r="3" {...strokeProps} />
          <line x1="22.5" y1="15" x2="12" y2="38" {...strokeProps} />
          <line x1="25.5" y1="15" x2="36" y2="38" {...strokeProps} />
          <path d="M15 29C20 32 28 32 33 29" {...strokeProps} />
        </svg>
      );
    case 'telescope':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M10 24L35 13L38 19L13 30Z" {...strokeProps} />
          <line x1="23" y1="26" x2="17" y2="40" {...strokeProps} />
          <line x1="25" y1="25" x2="31" y2="40" {...strokeProps} />
          <circle cx="38" cy="10" r="1.5" fill={color} />
        </svg>
      );
    case 'column':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M12 13H36M14 17H34M16 17V34M24 17V34M32 17V34M12 34H36M10 38H38" {...strokeProps} />
        </svg>
      );
    case 'lance':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <line x1="10" y1="38" x2="38" y2="10" {...strokeProps} />
          <path d="M31 11L39 9L37 17" {...strokeProps} />
          <path d="M18 22L26 30" {...strokeProps} />
          <circle cx="15" cy="33" r="4" {...strokeProps} />
        </svg>
      );
    case 'olive':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M12 37C17 25 25 18 36 11" {...strokeProps} />
          <path d="M21 25C15 24 13 19 16 15C20 16 22 20 21 25Z" {...strokeProps} />
          <path d="M28 19C28 13 32 10 36 12C35 16 32 19 28 19Z" {...strokeProps} />
          <path d="M24 27C29 27 33 29 33 33C29 34 25 31 24 27Z" {...strokeProps} />
        </svg>
      );
    case 'carpentry':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M12 12V36H36" {...strokeProps} />
          <path d="M18 12V30H36" {...strokeProps} />
          <line x1="12" y1="12" x2="18" y2="12" {...strokeProps} />
          <line x1="36" y1="30" x2="36" y2="36" {...strokeProps} />
        </svg>
      );
    case 'violin':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M24 10V38" {...strokeProps} />
          <path d="M24 15C18 15 16 21 20 24C16 27 16 35 24 35C32 35 32 27 28 24C32 21 30 15 24 15Z" {...strokeProps} />
          <line x1="12" y1="34" x2="36" y2="14" {...strokeProps} />
        </svg>
      );
    case 'seagull':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <path d="M8 26C14 18 20 18 24 24C28 18 34 18 40 26" {...strokeProps} />
          <path d="M14 31C19 27 29 27 34 31" {...strokeProps} />
        </svg>
      );
    case 'rose':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <circle cx="24" cy="20" r="8" {...strokeProps} />
          <circle cx="24" cy="20" r="4" {...strokeProps} />
          <line x1="24" y1="28" x2="24" y2="40" {...strokeProps} />
          <path d="M24 34C19 34 17 31 18 29" {...strokeProps} />
          <path d="M24 33C29 33 31 30 30 28" {...strokeProps} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
          <rect x="12" y="10" width="24" height="28" rx="1.5" {...strokeProps} />
          <line x1="17" y1="18" x2="31" y2="18" {...strokeProps} />
          <line x1="17" y1="24" x2="31" y2="24" {...strokeProps} />
          <line x1="17" y1="30" x2="25" y2="30" {...strokeProps} />
        </svg>
      );
  }
}

export function GuestPortrait({ guest, size = 'card', className = '' }: GuestPortraitProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = Boolean(guest.portraitUrl) && failedUrl !== guest.portraitUrl;

  if (showPhoto) {
    return (
      <div
        className={`relative overflow-hidden bg-[#1D1A18] ${className}`}
      >
        <img
          key={guest.portraitUrl}
          src={guest.portraitUrl}
          alt={`Retrato de estúdio de ${guest.name}`}
          referrerPolicy="no-referrer"
          loading={size === 'card' ? 'lazy' : 'eager'}
          onError={() => setFailedUrl(guest.portraitUrl ?? null)}
          className={`w-full h-full object-cover transition-transform duration-300 ${guest.portraitCropClass ?? 'object-top'}`}
        />
        {size === 'card' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 via-black/20 to-transparent"
          />
        )}
      </div>
    );
  }

  if (size === 'avatar') {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden border border-black/15 ${className}`}
        style={{ backgroundColor: guest.archivalTone.bg, color: guest.archivalTone.ink }}
        aria-label={`Retrato arquivístico de ${guest.name}`}
      >
        <span className="font-serif text-base font-semibold tracking-wide">
          {guest.monogram}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden p-5 select-none ${className}`}
      style={{
        backgroundColor: guest.archivalTone.bg,
        color: guest.archivalTone.ink,
      }}
      role="img"
      aria-label={`Placa de estúdio de ${guest.name}, ${guest.title}`}
    >
      {/* Subtle archival border inset */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 border"
        style={{ borderColor: `${guest.archivalTone.accent}45` }}
      />

      {/* Top archival index */}
      <div className="relative z-10 flex items-center justify-between gap-2 text-[11px] font-mono tracking-wider opacity-75">
        <span className="truncate">{guest.era}</span>
        <span className="font-sans text-[10px] tracking-wide opacity-90 shrink-0">
          {guest.categoryLabel}
        </span>
      </div>

      {/* Center monogram + custom period emblem */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-3 my-auto py-4">
        <div
          className="flex items-center justify-center w-20 h-20 rounded-full border"
          style={{
            borderColor: `${guest.archivalTone.accent}70`,
            backgroundColor: `${guest.archivalTone.accent}14`,
          }}
        >
          <ArchivalEmblem kind={guest.emblem} color={guest.archivalTone.accent} />
        </div>
        <span
          className="font-serif text-4xl font-semibold tracking-tight leading-none"
          style={{ color: guest.archivalTone.ink }}
        >
          {guest.monogram}
        </span>
      </div>

      {/* Bottom origin line */}
      <div className="relative z-10 flex items-center justify-between border-t pt-2.5 text-[11px] opacity-80" style={{ borderColor: `${guest.archivalTone.accent}35` }}>
        <span className="truncate max-w-[75%]">{guest.origin}</span>
        <span className="font-mono" style={{ color: guest.archivalTone.accent }}>
          {guest.isDarkFigure ? 'Arquivo' : 'Estúdio'}
        </span>
      </div>
    </div>
  );
}
