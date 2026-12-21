/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONTRACT_MODE?: 'chain' | 'mock'
  readonly VITE_CONTRACT_ID?: string
  readonly VITE_RPC_URL?: string
  readonly VITE_HORIZON_URL?: string
  readonly VITE_EXTRA_TOKEN?: string
}
