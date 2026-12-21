import { useState } from 'react'
import type { TokenInfo } from '../contract/types'
import { useI18n } from '../i18n'
import { rateFor, setRates, useRates } from '../lib/rates'

/** « ≈ 15 000 FCFA (indicatif) » sous un montant. N'apparaît que si on a un taux saisi pour ce jeton. */
export function Fcfa({ amount, token }: { amount: bigint; token: TokenInfo }) {
  const { t, lang } = useI18n()
  const rates = useRates()
  const rate = rateFor(token.symbol, rates)
  if (rate === null || amount <= 0n) return null
  const units = Number(amount) / 10 ** (token.decimals ?? 7)
  const fcfa = new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 0 }).format(units * rate)
  return <span className="fcfa muted">{t('fcfa.approx', { amount: fcfa })}</span>
}

/** Réglage du repère local : deux champs, rangés dans le pied de page. */
export function RatesEditor() {
  const { t } = useI18n()
  const rates = useRates()
  const [usd, setUsd] = useState(String(rates.usd || ''))
  const [xlm, setXlm] = useState(String(rates.xlm || ''))
  const num = (s: string) => {
    const n = Number(s.replace(',', '.'))
    return Number.isFinite(n) && n >= 0 ? n : 0
  }
  return (
    <details className="rates">
      <summary>{t('fcfa.title')}</summary>
      <p className="muted">{t('fcfa.help')}</p>
      <label className="rate-row">
        <span>{t('fcfa.usd')}</span>
        <input type="text" inputMode="decimal" value={usd} onChange={(e) => { setUsd(e.target.value); setRates({ ...rates, usd: num(e.target.value) }) }} />
      </label>
      <label className="rate-row">
        <span>{t('fcfa.xlm')}</span>
        <input type="text" inputMode="decimal" value={xlm} placeholder="—" onChange={(e) => { setXlm(e.target.value); setRates({ ...rates, xlm: num(e.target.value) }) }} />
      </label>
    </details>
  )
}
