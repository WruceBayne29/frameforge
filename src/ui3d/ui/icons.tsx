/**
 * Drawn glyphs for the structural tools and view layers, on lucide's 24 px grid with its
 * 1.5 stroke so they sit beside lucide's generic action icons.
 */
import type { ReactNode } from 'react';
import type { Toggle3D } from '../commands';
import type { Tool3D } from '../state';

export function Glyph({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="glyph"
    >
      {children}
    </svg>
  );
}

export const TOOL_GLYPHS: Record<Tool3D, ReactNode> = {
  select: <path d="M5 3l14 8-6 2-2 6z" />,
  node: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v5M12 16v5M3 12h5M16 12h5" />
    </>
  ),
  member: (
    <>
      <path d="M6.5 17.5l11-11" />
      <rect x="3" y="17" width="4" height="4" />
      <rect x="17" y="3" width="4" height="4" />
    </>
  ),
  plate: (
    <>
      <path d="M3 17l5-10h13l-5 10z" />
      <path d="M5.5 12h13M11.5 7l-3 10" />
    </>
  ),
  support: (
    <>
      <path d="M12 5l-6 10h12z" />
      <path d="M4 19h16M7 19l-2 2M11 19l-2 2M15 19l-2 2M19 19l-2 2" />
    </>
  ),
  load: (
    <>
      <path d="M4 20h16" />
      <path d="M6 4v11M18 4v11M12 4v11" />
      <path d="M4 13l2 2 2-2M10 13l2 2 2-2M16 13l2 2 2-2" />
    </>
  ),
  delete: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6" />,
};

export const TOGGLE_GLYPHS: Record<Toggle3D, ReactNode> = {
  deformed: (
    <>
      <path d="M3 8h18" opacity="0.45" />
      <path d="M3 8c4 9 14 9 18 0" strokeDasharray="2.5 2.5" />
    </>
  ),
  reactions: (
    <>
      <path d="M4 21h16" />
      <path d="M12 19V7M8 11l4-4 4 4" />
    </>
  ),
  loads: (
    <>
      <path d="M12 3v14M7 12l5 5 5-5" />
      <path d="M4 21h16" />
    </>
  ),
  supports: (
    <>
      <path d="M12 6l-6 10h12z" />
      <path d="M4 20h16" />
    </>
  ),
  labels: (
    <>
      <path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />
    </>
  ),
  grid: (
    <>
      <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
      <rect x="3" y="3" width="18" height="18" />
    </>
  ),
  utilisation: (
    <>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4-5" />
      <path d="M4 21h16" />
    </>
  ),
};
