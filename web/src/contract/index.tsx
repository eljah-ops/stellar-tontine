import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { ContractClient, SimulatedControls } from './client'
import { MockContract } from './mock'

interface Api {
  client: ContractClient
  /** Présent seulement avec le client simulé. */
  sim: SimulatedControls | null
}
const Ctx = createContext<Api | null>(null)

export function ContractProvider({ children }: { children: ReactNode }) {
  const value = useMemo<Api>(() => {
    // Point de branchement : quand le contrat sera déployé, retourner ici le client
    // basé sur les bindings générés (VITE_CONTRACT_MODE=chain) — les écrans ne changent pas.
    const mock = new MockContract()
    return { client: mock, sim: mock }
  }, [])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useContract(): Api {
  const v = useContext(Ctx)
  if (!v) throw new Error('useContract hors ContractProvider')
  return v
}
