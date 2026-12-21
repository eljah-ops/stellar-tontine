import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ContractClient, SimulatedControls } from './client'
import { MODE } from '../config'
import { MockContract } from './mock'

interface Api {
  client: ContractClient
  /** Présent seulement avec le client simulé. */
  sim: SimulatedControls | null
}
const Ctx = createContext<Api | null>(null)

export function ContractProvider({ children }: { children: ReactNode }) {
  const mock = useMemo(() => (MODE === 'mock' ? new MockContract() : null), [])
  const [chain, setChain] = useState<ContractClient | null>(null)
  useEffect(() => {
    if (MODE === 'mock') return
    // Le SDK Stellar est volumineux : il se charge après le premier affichage, dans son propre fichier.
    import('./chain').then((m) => setChain(new m.ChainContract()))
  }, [])
  const value = useMemo<Api | null>(() => {
    if (mock) return { client: mock, sim: mock }
    return chain ? { client: chain, sim: null } : null
  }, [mock, chain])
  if (!value) return <div className="boot" role="status" aria-busy="true">Cercle…</div>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useContract(): Api {
  const v = useContext(Ctx)
  if (!v) throw new Error('useContract hors ContractProvider')
  return v
}
