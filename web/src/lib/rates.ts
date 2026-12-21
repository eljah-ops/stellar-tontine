import { useSyncExternalStore } from 'react'

/**
 * Repère local indicatif : FCFA pour 1 dollar (USDC, DUSD) et pour 1 XLM. Valeurs saisies par l'utilisateur,
 * gardées dans ce navigateur. Ce n'est jamais un cours de marché : le XLM du testnet n'a aucune valeur.
 */
export interface Rates {
  usd: number
  xlm: number
}
const KEY = 'cercle.rates'
const DEFAULTS: Rates = { usd: 600, xlm: 0 } // XLM : vide tant que l'utilisateur ne saisit pas un taux

let snapshot: Rates = read()
const listeners = new Set<() => void>()

function read(): Rates {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Rates> | null
    const ok = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e9
    return { usd: ok(raw?.usd) ? (raw!.usd as number) : DEFAULTS.usd, xlm: ok(raw?.xlm) ? (raw!.xlm as number) : DEFAULTS.xlm }
  } catch {
    return DEFAULTS
  }
}

export function setRates(r: Rates) {
  snapshot = r
  try {
    localStorage.setItem(KEY, JSON.stringify(r))
  } catch {
    /* stockage indisponible : le repère reste valable pour la session */
  }
  listeners.forEach((l) => l())
}

export function useRates(): Rates {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => snapshot,
  )
}

/** FCFA par unité entière du jeton, ou null si on n'a pas de repère pour lui. */
export function rateFor(symbol: string, r: Rates): number | null {
  if (symbol === 'USDC' || symbol === 'DUSD') return r.usd > 0 ? r.usd : null
  if (symbol === 'XLM') return r.xlm > 0 ? r.xlm : null
  return null
}
