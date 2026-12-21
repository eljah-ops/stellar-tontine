import type { SVGProps } from 'react'

/** Icônes dessinées pour ce projet (aucun jeu d'icônes tiers). */
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export const IconBack = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M15 5l-7 7 7 7" /></svg>
)
export const IconCheck = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M4 12.5l5 5L20 6.5" /></svg>
)
export const IconPlus = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M12 5v14M5 12h14" /></svg>
)
export const IconWallet = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M4 7.5A2.5 2.5 0 016.5 5H18v3" /><rect x="4" y="8" width="16" height="11" rx="3" /><circle cx="16" cy="13.5" r="1" fill="currentColor" /></svg>
)
export const IconClock = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
)

/** Logo : un cercle de pastilles dont une est mise en valeur. */
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#1f2d2a" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="#f4ecdc" strokeWidth="3" strokeDasharray="10 3.5" />
      <circle cx="16" cy="7" r="3.2" fill="#d2603a" />
    </svg>
  )
}

/** Illustration d'état vide : un cercle ouvert qui attend ses membres. */
export function EmptyRing() {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="34" fill="none" stroke="#cdbf9f" strokeWidth="9" strokeDasharray="30 9" strokeLinecap="round" />
      <circle cx="48" cy="14" r="7" fill="#b8461f" />
      <path d="M40 50h16M48 42v16" stroke="#1f2d2a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
