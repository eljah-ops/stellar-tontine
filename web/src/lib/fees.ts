import { useEffect, useState } from 'react'
import { CONFIG } from '../config'
import type { ContractClient } from '../contract/client'
import type { CreateCircleInput } from '../contract/types'

const STROOPS = 10_000_000n
/** Valeurs mesurées sur le testnet (docs/MESURES.md : create ≈ 2,25 XLM, join ≈ 0,81 XLM) : repli quand la simulation n'est pas disponible. */
export const FALLBACK_FEE: Record<'create' | 'join', bigint> = {
  create: 22_500_000n, // ≈ 2,25 XLM
  join: 8_100_000n, // ≈ 0,81 XLM
}

export interface FeeCheck {
  /** Frais estimés (stroops). */
  fee: bigint
  /** Vrai si lu dans la simulation de la transaction, faux si valeur mesurée de repli. */
  live: boolean
  /** XLM nécessaires en tout : frais + dépôt si le jeton du cercle est le XLM. */
  required: bigint
  balance: bigint | null
  /** Le compte n'a pas assez de XLM pour signer. */
  short: boolean
}

export const formatXlm = (stroops: bigint) => {
  const whole = stroops / STROOPS
  const cents = Number((stroops % STROOPS) / 100_000n) // centièmes de XLM
  return `${whole}.${String(cents).padStart(2, '0')}`
}

/**
 * Estime les frais réseau d'une création ou d'une adhésion (lecture de la simulation, repli sur la mesure)
 * et vérifie que le solde XLM du compte suffit. Rien n'est signé ici.
 */
export function useFeeCheck(
  client: ContractClient,
  op: 'create' | 'join',
  who: string | undefined,
  arg: CreateCircleInput | { id: number; who: string } | null,
  /** Montant en XLM à bloquer en plus des frais (dépôt) quand le jeton du cercle est le XLM. */
  extraXlm: bigint,
): FeeCheck | null {
  const [state, setState] = useState<{ fee: bigint | null; balance: bigint | null } | null>(null)
  const [tick, setTick] = useState(0)
  // le solde change (friendbot, autre onglet) : on relit toutes les 10 s
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 10_000)
    return () => clearInterval(id)
  }, [])
  const key = JSON.stringify(arg, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))
  useEffect(() => {
    if (client.mode !== 'chain' || !who || !arg) return
    let alive = true
    const timer = setTimeout(async () => {
      const [fee, balance] = await Promise.all([
        client.estimateFee(op, arg),
        client.balanceOf(CONFIG.nativeSac, who).catch(() => null),
      ])
      if (alive) setState({ fee, balance })
    }, 500) // on attend la fin de la saisie
    return () => {
      alive = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, op, who, key, tick])
  if (client.mode !== 'chain' || !who) return null
  const fee = state?.fee ?? FALLBACK_FEE[op]
  const required = fee + extraXlm
  const balance = state?.balance ?? null
  return { fee, live: state?.fee != null, required, balance, short: balance !== null && balance < required }
}
