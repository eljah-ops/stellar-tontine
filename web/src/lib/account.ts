import { t } from '../i18n'
import { CONFIG } from '../config'
import { ContractError } from '../contract/types'
import { toContractError } from './errors'
import { getSigner } from '../wallet/signer'

export interface AccountStatus {
  /** Le compte existe sur le testnet (financé en XLM). */
  funded: boolean
  xlm: string
  /** Ligne de confiance DUSD présente. */
  trustline: boolean
  /** Lignes de confiance présentes, par code d'actif (ex. DUSD, USDC). */
  lines: Record<string, boolean>
}

export async function fetchAccountStatus(address: string): Promise<AccountStatus> {
  const r = await fetch(`${CONFIG.horizonUrl}/accounts/${address}`).catch(() => {
    throw new ContractError('Network')
  })
  if (r.status === 404) return { funded: false, xlm: '0', trustline: false, lines: {} }
  if (!r.ok) throw new ContractError('Network')
  const body = (await r.json()) as { balances: { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string }[] }
  const native = body.balances.find((b) => b.asset_type === 'native')
  const trust = body.balances.some((b) => b.asset_code === CONFIG.dusd.code && b.asset_issuer === CONFIG.dusd.issuer)
  const has = (code: string, issuer: string) => body.balances.some((b) => b.asset_code === code && b.asset_issuer === issuer)
  return { funded: true, xlm: native?.balance ?? '0', trustline: trust, lines: { [CONFIG.dusd.code]: trust, [CONFIG.usdc.code]: has(CONFIG.usdc.code, CONFIG.usdc.issuer) } }
}

/** Demande des XLM de test au friendbot (réseau de test uniquement). */
export async function fundWithFriendbot(address: string): Promise<void> {
  const r = await fetch(`${CONFIG.friendbotUrl}?addr=${encodeURIComponent(address)}`).catch(() => {
    throw new ContractError('Network')
  })
  if (!r.ok) {
    // Déjà financé : friendbot répond 400, ce n'est pas bloquant.
    const st = await fetchAccountStatus(address)
    if (!st.funded) throw new ContractError('Network', t('err.friendbot', { n: r.status }))
  }
}

/** Crée la ligne de confiance DUSD (opération classique changeTrust), signée par le compte connecté. */
export const addDusdTrustline = (address: string) => addTrustline(address, CONFIG.dusd.code, CONFIG.dusd.issuer)

/** Ligne de confiance pour un actif classique (DUSD, USDC…), signée par le compte connecté. */
export async function addTrustline(address: string, code: string, issuer: string): Promise<string> {
  const signer = getSigner()
  if (!signer || signer.address !== address) throw new ContractError('NotAuthorized')
  try {
    const { Asset, BASE_FEE, Operation, TransactionBuilder, rpc } = await import('tontine-client')
    const server = new rpc.Server(CONFIG.rpcUrl)
    const account = await server.getAccount(address)
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: CONFIG.networkPassphrase })
      .addOperation(Operation.changeTrust({ asset: new Asset(code, issuer) }))
      .setTimeout(120)
      .build()
    const signed = TransactionBuilder.fromXDR(await signer.signTransaction(tx.toXDR(), CONFIG.networkPassphrase), CONFIG.networkPassphrase)
    const sent = await server.sendTransaction(signed)
    if (sent.status === 'ERROR') throw new Error('transaction rejected')
    const done = await server.pollTransaction(sent.hash, { attempts: 30 })
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error('transaction failed')
    return sent.hash
  } catch (e) {
    throw toContractError(e)
  }
}
