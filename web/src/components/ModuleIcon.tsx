import type { ModuleName } from '@/types/events';

// 16×16 stroke-based SVGs. Functionally distinct silhouettes — the
// shape itself communicates what the module does, not just the color.
// Uses currentColor so the parent sets the color (typically
// text-text-secondary when idle, text-text-primary on hover).

const ICON_SIZE = 16;

export function ModuleIcon({ module }: { module: ModuleName }) {
  switch (module) {
    case 'dns':
      return (
        <svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="8" cy="4" r="1.75" />
          <circle cx="3" cy="12" r="1.75" />
          <circle cx="13" cy="12" r="1.75" />
          <path d="M8 5.75v2M8 7.75l-3.5 2.5M8 7.75l3.5 2.5" />
        </svg>
      );
    case 'http':
      return (
        <svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 2h5l3 3v9H4z" />
          <path d="M9 2v3h3" />
        </svg>
      );
    case 'tls':
      return (
        <svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="7" width="10" height="7" rx="1" />
          <path d="M5 7V5a3 3 0 0 1 6 0v2" />
        </svg>
      );
    case 'headers':
      return (
        <svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 4h10M3 8h10M3 12h6" />
        </svg>
      );
    case 'websocket':
      return (
        <svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h10M11 4l2 2-2 2M13 10H3M5 8l-2 2 2 2" />
        </svg>
      );
  }
}