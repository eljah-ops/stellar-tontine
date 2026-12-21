import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { ContractClient, SimulatedControls } from './client'
import { MODE } from '../config'
import { ChainContract } from './chain'
import { MockContract } from './mock'

interface Api {
  client: ContractClient
  /** Présent seulement avec le client simulé. */
  sim: SimulatedControls | null
}
const Ctx = createContext<Api | null>(null)

export function ContractProvider({ children }: { children: ReactNode }) {
  const value = useMemo<Api>(() => {
    // VITE_CONTRACT_MODE=mock : contrat simulé ; sinon (défaut) : contrat réel sur testnet.
    if (MODE === 'mock') {
      const mock = new MockContract()
      return { client: mock, sim: mock }
    }
    return { client: new ChainContract(), sim: null }
  }, [])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useContract(): Api {
  const v = useContext(Ctx)
  if (!v) throw new Error('useContract hors ContractProvider')
  return v
}
