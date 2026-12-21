import { useI18n } from '../i18n'
import { formatXlm, type FeeCheck } from '../lib/fees'

/** « Frais réseau estimés ≈ X XLM, essentiellement le stockage du cercle pour 180 jours » + alerte si le solde XLM ne suffit pas. */
export function FeeNotice({ check, op }: { check: FeeCheck | null; op: 'create' | 'join' }) {
  const { t } = useI18n()
  if (!check) return null
  return (
    <>
      <p className="notice fee-notice">
        {t(op === 'create' ? 'fee.create' : 'fee.join', { amount: formatXlm(check.fee) })}{' '}
        <span className="muted">{check.live ? t('fee.live') : t('fee.measured')}</span>
      </p>
      {check.short && (
        <p className="alert" role="alert">
          {t('fee.short', { need: formatXlm(check.required), have: formatXlm(check.balance ?? 0n) })}
        </p>
      )}
    </>
  )
}
