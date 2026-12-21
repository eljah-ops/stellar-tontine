interface Props {
  seats: number
  /** Index des places « remplies » (payé / membre présent). */
  filled: boolean[]
  /** Index du bénéficiaire du tour (si actif). */
  beneficiary?: number
  /** Texte central. */
  center: string
  sub?: string
  label: string
}

const CX = 100
const CY = 100
const R = 78

function arc(a0: number, a1: number) {
  const p = (a: number) => [CX + R * Math.cos(a), CY + R * Math.sin(a)]
  const [x0, y0] = p(a0)
  const [x1, y1] = p(a1)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

/** Anneau : une pastille par place du cercle. Rempli = présent / a payé ; terre cuite = bénéficiaire. */
export function Ring({ seats, filled, beneficiary, center, sub, label }: Props) {
  const gap = seats > 8 ? 0.1 : 0.16
  const step = (Math.PI * 2) / seats
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={label}>
      <circle cx={CX} cy={CY} r={R + 17} fill="none" stroke="var(--rule)" strokeWidth="1" strokeDasharray="2 5" />
      {Array.from({ length: seats }, (_, i) => {
        const a0 = -Math.PI / 2 + i * step + gap / 2
        const a1 = -Math.PI / 2 + (i + 1) * step - gap / 2
        const isB = beneficiary === i
        const done = filled[i]
        return (
          <path
            key={i}
            className="ring-seg"
            d={arc(a0, a1)}
            fill="none"
            strokeLinecap="round"
            strokeWidth={isB ? 16 : 12}
            stroke={isB ? 'var(--clay)' : done ? 'var(--ink)' : 'var(--paper-3)'}
            strokeDasharray={!done && !isB ? '1 0' : undefined}
          />
        )
      })}
      <text x={CX} y={sub ? CY + 2 : CY + 12} textAnchor="middle" className="ring-center-1" fontSize="40">
        {center}
      </text>
      {sub && (
        <text x={CX} y={CY + 26} textAnchor="middle" className="ring-center-2" fontSize="12">
          {sub}
        </text>
      )}
    </svg>
  )
}
