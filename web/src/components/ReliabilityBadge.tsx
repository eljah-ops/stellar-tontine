import { useI18n } from '../i18n'
import { onTimeRate } from '../lib/reliability'
import { IconCheck } from './Icons'

/** « 0 défaut » en vert, sinon « n défaut(s) sur m tours ». Calculé à partir de get_member, jamais stocké. */
export function ReliabilityBadge({ rounds, defaults }: { rounds: number; defaults: number }) {
  const { t, tp } = useI18n()
  if (defaults === 0) {
    return (
      <span className="chip chip-active" title={t('reliability.tip')}>
        <IconCheck width={12} height={12} /> {rounds > 0 ? t('reliability.clean', { rounds }) : tp('default', 0)}
      </span>
    )
  }
  const rate = onTimeRate(rounds, defaults)
  return (
    <span className="chip chip-warn" title={t('reliability.tip')}>
      {tp('default', defaults)}{rate !== null ? ` · ${rate} %` : ''}
    </span>
  )
}
