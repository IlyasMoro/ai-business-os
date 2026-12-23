import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/* The AIBOS menu icons: one family, drawn on a 24 grid with the same line
   weight and round ends. Each has a softly filled shape behind its lines, so
   the section's colour reads at a glance. Everything uses currentColor. */

function MenuIcon({ className, tint, children }: { className?: string; tint: ReactNode; children?: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cn("overflow-visible", className)}>
      <g fill="currentColor" fillOpacity={0.24}>{tint}</g>
      {children}
    </svg>
  );
}

type P = { className?: string };

export const HomeIcon = ({ className }: P) => (
  <MenuIcon className={className} tint={<path d="M4 11.1 10.9 5a1.7 1.7 0 0 1 2.2 0L20 11.1V18a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 18z" />}>
    <path d="M9.4 20.2v-4a1.5 1.5 0 0 1 1.5-1.5h2.2a1.5 1.5 0 0 1 1.5 1.5v4" />
  </MenuIcon>
);

export const SalesIcon = ({ className }: P) => (
  <MenuIcon className={className} tint={<path d="M6.9 8.2h10.2a1.6 1.6 0 0 1 1.6 1.4l.9 8.6a2 2 0 0 1-2 2.2H6.4a2 2 0 0 1-2-2.2l.9-8.6a1.6 1.6 0 0 1 1.6-1.4z" />}>
    <path d="M8.7 10.6V7a3.3 3.3 0 0 1 6.6 0v3.6" />
    <path d="M9.3 14.6a3.2 3.2 0 0 0 5.4 0" />
  </MenuIcon>
);

export const OperationsIcon = ({ className }: P) => (
  <MenuIcon className={className} tint={<path d="M11 3.9a2 2 0 0 1 2 0l5.8 3.3a1.6 1.6 0 0 1 .8 1.4v6.8a1.6 1.6 0 0 1-.8 1.4L13 20.1a2 2 0 0 1-2 0l-5.8-3.3a1.6 1.6 0 0 1-.8-1.4V8.6a1.6 1.6 0 0 1 .8-1.4z" />}>
    <path d="m4.8 7.9 7.2 4.1 7.2-4.1M12 12v8.3" />
    <path d="m8.3 5.6 7.3 4.2v2.6" />
  </MenuIcon>
);

export const FinanceIcon = ({ className }: P) => (
  <MenuIcon className={className} tint={<path d="M3.8 8.2h14.4a2 2 0 0 1 2 2v7.9a2 2 0 0 1-2 2H6a2.2 2.2 0 0 1-2.2-2.2z" />}>
    <path d="M3.8 8.2V6.6a2.2 2.2 0 0 1 2.2-2.2h9.6a1.6 1.6 0 0 1 1.6 1.6v2.2" />
    <path d="M20.2 12.1h-3.4a2 2 0 0 0 0 4h3.4" />
  </MenuIcon>
);

export const PeopleIcon = ({ className }: P) => (
  <MenuIcon
    className={className}
    tint={
      <>
        <circle cx="9.2" cy="7.9" r="3.5" />
        <path d="M2.9 19.4a6.3 6.3 0 0 1 12.6 0 .8.8 0 0 1-.8.8h-11a.8.8 0 0 1-.8-.8z" />
      </>
    }
  >
    <path d="M15.6 4.7a3.4 3.4 0 0 1 0 6.4M18 13.9a6 6 0 0 1 3.2 5.3" />
  </MenuIcon>
);

export const WorkIcon = ({ className }: P) => (
  <MenuIcon className={className} tint={<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="4" />}>
    <path d="M8.2 8v7.6M12 8v3.8M15.8 8v5.8" strokeWidth={2.2} />
  </MenuIcon>
);

export const ConnectIcon = ({ className }: P) => (
  <MenuIcon
    className={className}
    tint={
      <>
        <circle cx="6.4" cy="12" r="2.9" />
        <circle cx="17.4" cy="6.2" r="2.5" />
        <circle cx="17.4" cy="17.8" r="2.5" />
      </>
    }
  >
    <path d="m9 10.6 6.1-3.2M9 13.4l6.1 3.2" />
  </MenuIcon>
);

export const SettingsIcon = ({ className }: P) => (
  <MenuIcon
    className={className}
    tint={
      <>
        <circle cx="15" cy="7.2" r="2.7" />
        <circle cx="9" cy="16.8" r="2.7" />
      </>
    }
  >
    <path d="M3.8 7.2h8.5M17.7 7.2h2.5M3.8 16.8h2.5M11.7 16.8h8.5" />
  </MenuIcon>
);

export const PlatformIcon = ({ className }: P) => (
  <MenuIcon
    className={className}
    tint={
      <>
        <rect x="3.8" y="4" width="16.4" height="7" rx="2.2" />
        <rect x="3.8" y="13" width="16.4" height="7" rx="2.2" />
      </>
    }
  >
    <path d="M7.4 7.5h.01M7.4 16.5h.01" strokeWidth={2.4} />
    <path d="M11.4 7.5h5M11.4 16.5h5" />
  </MenuIcon>
);

export const FavouritesIcon = ({ className }: P) => (
  <MenuIcon className={className} tint={<path d="M11 4.3a1.1 1.1 0 0 1 2 0l1.9 3.9 4.3.6a1.1 1.1 0 0 1 .6 1.9l-3.1 3 .7 4.3a1.1 1.1 0 0 1-1.6 1.2L12 17.2l-3.8 2a1.1 1.1 0 0 1-1.6-1.2l.7-4.3-3.1-3a1.1 1.1 0 0 1 .6-1.9l4.3-.6z" />} />
);
