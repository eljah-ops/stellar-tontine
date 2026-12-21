import { DEMO_ACCOUNTS } from '../contract/mock'
import type { Address } from '../contract/types'

const UNIT = 10_000_000n

/** Montant en stroops → « 1 234,5 » (jusqu'à 2 décimales, jamais d'arrondi trompeur sur les petits montants). */
export function formatAmount(v: bigint): string {
  const neg = v < 0n
  const abs = neg ? -v : v
  const whole = abs / UNIT
  const frac = abs % UNIT
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')
  let fracStr = frac.toString().padStart(7, '0').replace(/0+$/, '')
  if (fracStr.length > 2) fracStr = fracStr.slice(0, 2).replace(/0+$/, '') || ''
  const out = fracStr ? `${wholeStr},${fracStr}` : wholeStr
  return (neg ? '−' : '') + out
}

export function parseAmount(input: string): bigint | null {
  const s = input.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,7})?$/.test(s)) return null
  const [w, f = ''] = s.split('.')
  return BigInt(w) * UNIT + BigInt(f.padEnd(7, '0'))
}

export function shortAddress(a: Address): string {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a
}

/** Nom lisible : alias des comptes de démonstration, sinon adresse abrégée. */
export function displayName(a: Address): string {
  return DEMO_ACCOUNTS.find((d) => d.address === a)?.alias ?? shortAddress(a)
}

export function isDemoAlias(a: Address): boolean {
  return DEMO_ACCOUNTS.some((d) => d.address === a)
}

const MIN = 60
const H = 3600
const D = 86400

/** Durée en français : « 7 jours », « 1 jour 12 h », « 45 min ». */
export function formatDuration(s: number): string {
  if (s < MIN) return `${Math.max(0, Math.round(s))} s`
  if (s < H) return `${Math.round(s / MIN)} min`
  if (s < D) {
    const h = Math.floor(s / H)
    const m = Math.round((s % H) / MIN)
    return m ? `${h} h ${m} min` : `${h} h`
  }
  const totalH = Math.round(s / H)
  const d = Math.floor(totalH / 24)
  const h = totalH % 24
  const days = `${d} ${d > 1 ? 'jours' : 'jour'}`
  return h ? `${days} ${h} h` : days
}

/** Temps restant avant `target`, ou « dépassé de … ». */
export function formatRemaining(target: number, now: number): { text: string; late: boolean } {
  const diff = target - now
  return diff >= 0
    ? { text: formatDuration(diff), late: false }
    : { text: formatDuration(-diff), late: true }
}

export function plural(n: number, one: string, many: string): string {
  return new Intl.PluralRules('fr').select(n) === 'one' || n === 0 ? one : many
}

export function formatDate(ts: number): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
    new Date(ts * 1000),
  )
}
