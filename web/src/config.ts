import deployments from '../../deployments/testnet.json'

/** « chain » : contrat réel sur testnet (défaut). « mock » : contrat simulé en mémoire. */
export const MODE: 'chain' | 'mock' = import.meta.env.VITE_CONTRACT_MODE === 'mock' ? 'mock' : 'chain'

export const CONFIG = {
  contractId: (import.meta.env.VITE_CONTRACT_ID as string | undefined) || deployments.tontine.contractId,
  rpcUrl: (import.meta.env.VITE_RPC_URL as string | undefined) || deployments.rpcUrl,
  horizonUrl: (import.meta.env.VITE_HORIZON_URL as string | undefined) || 'https://horizon-testnet.stellar.org',
  networkPassphrase: deployments.networkPassphrase,
  friendbotUrl: deployments.friendbotUrl,
  explorerTxUrl: deployments.explorerTxUrl,
  explorerContractUrl: deployments.explorerTxUrl.replace('/tx/', '/contract/'),
  dusd: deployments.dusd,
  /** SAC du XLM natif : jeton utilisable sans rien émettre (le friendbot en donne). */
  nativeSac: deployments.nativeSacContractId,
  /** Compte public existant sur testnet, utilisé uniquement comme source des simulations (lectures). Jamais signé. */
  readSource: deployments.dusd.issuer,
}
