import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Address } from '../contract/types'
import { setSigner } from './signer'

export type WalletSource = 'wallet' | 'demo' | 'local'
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
  /** Compte de test local, jetable, généré dans le navigateur (testnet uniquement). */
  connectLocal: () => Promise<void>
  disconnect: () => Promise<void>
}

const Ctx = createContext<WalletApi | null>(null)
const KEY = 'tontine.session'
/** Clé jetable du compte de test local : sessionStorage seulement (disparaît à la fermeture de l'onglet). */
const LOCAL_KEY = 'tontine.local-test-key'

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Session
    if (s.source === 'local' && !sessionStorage.getItem(LOCAL_KEY)) return null
    return s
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

  // Branche le signataire correspondant à la session pour le client de chaîne.
  useEffect(() => {
    if (!session || session.source === 'demo') {
      setSigner(null)
      return
    }
    const address = session.address
    if (session.source === 'local') {
      const secret = sessionStorage.getItem(LOCAL_KEY)
      if (!secret) {
        setSigner(null)
        return
      }
      setSigner({
        address,
        signTransaction: async (xdr, passphrase) => {
          // le SDK Stellar n'est chargé qu'à la première signature (hors du premier affichage)
          const { Keypair, TransactionBuilder } = await import('tontine-client')
          const kp = Keypair.fromSecret(secret)
          const tx = TransactionBuilder.fromXDR(xdr, passphrase)
          tx.sign(kp)
          return tx.toXDR()
        },
      })
      return
    }
    setSigner({
      address,
      signTransaction: async (xdr, networkPassphrase) => {
        const kit = await loadKit()
        const { signedTxXdr } = await kit.signTransaction(xdr, { networkPassphrase, address })
        return signedTxXdr
      },
    })
  }, [session])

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

  const connectLocal = useCallback(async () => {
    const { Keypair } = await import('tontine-client')
    let secret = sessionStorage.getItem(LOCAL_KEY)
    if (!secret) {
      secret = Keypair.random().secret()
      sessionStorage.setItem(LOCAL_KEY, secret)
    }
    persist({ address: Keypair.fromSecret(secret).publicKey(), source: 'local' })
  }, [])

  const disconnect = useCallback(async () => {
    if (session?.source === 'wallet') {
      try {
        const kit = await loadKit()
        await kit.disconnect()
      } catch {
        /* le portefeuille peut déjà être déconnecté */
      }
    }
    // Le compte local garde sa clé en sessionStorage tant que l'onglet reste ouvert (pour se reconnecter).
    persist(null)
  }, [session])

  const value = useMemo(
    () => ({ session, connecting, connectWallet, connectDemo, connectLocal, disconnect }),
    [session, connecting, connectWallet, connectDemo, connectLocal, disconnect],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWallet(): WalletApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useWallet hors WalletProvider')
  return v
}
