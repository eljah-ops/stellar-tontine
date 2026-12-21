import { useEffect, useState } from 'react'
import { CONFIG } from '../config'
import { useContract } from '../contract'
import type { TokenInfo } from '../contract/types'
import { t } from '../i18n'

const cache = new Map<string, Promise<TokenInfo>>()

/** Jeton affiché tant que (ou si) son contrat ne répond pas : adresse abrégée, jamais un mot en anglais figé. */
export function fallbackToken(address: string): TokenInfo {
  return {
    address,
    symbol: t('token.fallback', { addr: `${address.slice(0, 4)}…${address.slice(-4)}` }),
    name: address,
    isDemo: false,
    decimals: 7,
    unresolved: true,
  }
}

async function readView(address: string, fn: string): Promise<unknown> {
  const { Account, BASE_FEE, Contract, Keypair, TransactionBuilder, rpc, scValToNative } = await import('tontine-client')
  const server = new rpc.Server(CONFIG.rpcUrl)
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), {
    fee: BASE_FEE,
    networkPassphrase: CONFIG.networkPassphrase,
  })
    .addOperation(new Contract(address).call(fn))
    .setTimeout(30)
    .build()
  const sim = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim) || !sim.result) throw new Error(`${fn} indisponible`)
  return scValToNative(sim.result.retval)
}

/** Lit symbole et décimales d'un contrat jeton (SAC ou SEP-41). Mis en cache ; repli propre en cas d'échec. */
export function resolveToken(address: string): Promise<TokenInfo> {
  let p = cache.get(address)
  if (!p) {
    p = (async () => {
      try {
        const [symbol, decimals] = await Promise.all([readView(address, 'symbol'), readView(address, 'decimals')])
        const sym = String(symbol).slice(0, 12)
        return { address, symbol: sym, name: sym, isDemo: false, decimals: Number(decimals) }
      } catch {
        cache.delete(address) // on réessaiera plus tard
        return fallbackToken(address)
      }
    })()
    cache.set(address, p)
  }
  return p
}

/** Jeton d'un cercle : liste connue d'abord, sinon lecture sur le contrat du jeton. */
export function useToken(address: string): TokenInfo {
  const { client } = useContract()
  const known = client.tokens.find((tk) => tk.address === address)
  const [resolved, setResolved] = useState<TokenInfo | null>(null)
  useEffect(() => {
    if (known || client.mode !== 'chain') return
    let alive = true
    resolveToken(address).then((tk) => alive && setResolved(tk))
    return () => {
      alive = false
    }
  }, [address, known, client])
  return known ?? (resolved && resolved.address === address ? resolved : fallbackToken(address))
}
