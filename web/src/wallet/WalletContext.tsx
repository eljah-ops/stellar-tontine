import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Address } from '../contract/types'

export type WalletSource = 'wallet' | 'demo'
export interface Session {
  address: Address
  source: WalletSource
}

interface WalletApi {
  session: Session | null
  connecting: boolean
  /** Ouvre la fenêtre de Stellar Wallets Kit. */
  connectWallet: () => Promise<void>
  /** Mode simulé : agir au nom d'un compte de démonstration. */
  connectDemo: (address: Address) => void
  disconnect: () => Promise<void>
}

const Ctx = createContext<WalletApi | null>(null)
const KEY = 'tontine.demo-session'

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

let kitReady = false
async function loadKit() {
  const { StellarWalletsKit } = await import('@stellar-wallets-kit/kit')
  if (!kitReady) {
    const { defaultModules } = await import('@stellar-wallets-kit/kit/modules/utils')
    StellarWalletsKit.init({ modules: defaultModules() })
    kitReady = true
  }
  return StellarWalletsKit
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(loadSession)
  const [connecting, setConnecting] = useState(false)

  const persist = (s: Session | null) => {
    setSession(s)
    if (s) sessionStorage.setItem(KEY, JSON.stringify(s))
    else sessionStorage.removeItem(KEY)
  }

  const connectWallet = useCallback(async () => {
    setConnecting(true)
    try {
      const kit = await loadKit()
      const { address } = await kit.authModal()
      persist({ address, source: 'wallet' })
    } finally {
      setConnecting(false)
    }
  }, [])

  const connectDemo = useCallback((address: Address) => persist({ address, source: 'demo' }), [])

  const disconnect = useCallback(async () => {
    if (session?.source === 'wallet') {
      try {
        const kit = await loadKit()
        await kit.disconnect()
      } catch {
        /* le portefeuille peut déjà être déconnecté */
      }
    }
    persist(null)
  }, [session])

  const value = useMemo(
    () => ({ session, connecting, connectWallet, connectDemo, disconnect }),
    [session, connecting, connectWallet, connectDemo, disconnect],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWallet(): WalletApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useWallet hors WalletProvider')
  return v
}
