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
  /** USDC de test de Circle (docs/USDC-TESTNET.md) ; faucet : 10 USDC par demande. */
  usdc: {
    code: 'USDC',
    issuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
    sacContractId: 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA',
    faucetUrl: 'https://faucet.circle.com',
  },
  /** SAC du XLM natif : jeton utilisable sans rien émettre (le friendbot en donne). */
  nativeSac: deployments.nativeSacContractId,
  /** Compte public existant sur testnet, utilisé uniquement comme source des simulations (lectures). Jamais signé. */
  readSource: deployments.dusd.issuer,
}
