import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { IconBack } from '../components/Icons'
import { useI18n } from '../i18n'
import type { Key } from '../i18n/fr'

const MEMBERS = 5

/** Visite guidée : un cercle fictif de 5 amis, 25 jetons par tour. Aucune interaction avec la blockchain. */
const STEPS = [
  { filled: [true, true, true, true, true], ben: undefined, center: '5/5', sub: '' },
  { filled: [true, true, true, true, true], ben: 0, center: '5/5', sub: '25' },
  { filled: [true, true, true, true, true], ben: 0, center: '125', sub: '→ A' },
  { filled: [true, true, false, true, true], ben: 1, center: '4/5', sub: '!' },
  { filled: [true, true, true, true, true], ben: undefined, center: '✓', sub: '5 × 125' },
] as const

export function Learn() {
  const { t } = useI18n()
  const [i, setI] = useState(0)
  const step = STEPS[i]
  const n = i + 1
  const gloss = ['contribution', 'pot', 'guarantee', 'default', 'grace', 'round'] as const
  return (
    <>
      <Link to="/" className="back">
        <IconBack /> {t('common.back')}
      </Link>
      <section className="tour" aria-labelledby="tour-title">
        <h1 id="tour-title">{t('tour.title')}</h1>
        <p className="muted">{t('tour.lead')}</p>
        <div className="tour-card card">
          <div className="ring-wrap">
            <Ring
              seats={MEMBERS}
              filled={[...step.filled]}
              beneficiary={step.ben}
              center={step.center}
              sub={step.sub}
              label={t('tour.ring.label', { n })}
            />
          </div>
          <p className="eyebrow">{t('tour.step', { a: n, b: STEPS.length })}</p>
          <h2>{t(`tour.s${n}.t` as Key)}</h2>
          <p aria-live="polite">{t(`tour.s${n}.d` as Key)}</p>
          <div className="tour-nav">
            <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>
              {t('tour.prev')}
            </button>
            {i < STEPS.length - 1 ? (
              <button className="btn btn-primary" onClick={() => setI(i + 1)}>
                {t('tour.next')}
              </button>
            ) : (
              <Link className="btn btn-primary" to="/nouveau">
                {t('tour.cta')}
              </Link>
            )}
          </div>
        </div>
      </section>
      <section aria-labelledby="gloss-title">
        <h2 id="gloss-title">{t('gloss.title')}</h2>
        <dl className="gloss">
          {gloss.map((g) => (
            <div key={g}>
              <dt>{t(`gloss.${g}` as Key)}</dt>
              <dd>{t(`gloss.${g}.d` as Key)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  )
}
