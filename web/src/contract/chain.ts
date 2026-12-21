import {
  Account,
  Address,
  BASE_FEE,
  Client,
  Contract,
  Keypair,
  Status,
  TransactionBuilder,
  rpc,
  scValToNative,
  type Circle as RawCircle,
} from 'tontine-client'
import { CONFIG } from '../config'
import { toContractError } from '../lib/errors'
import { getSigner } from '../wallet/signer'
import type { ContractClient } from './client'
import {
  ContractError,
  CONTRACT_ERROR_BY_NUMBER,
  type ContractErrorCode,
  type Address as Addr,
  type Circle,
  type CircleStatus,
  type CreateCircleInput,
  type Member,
  type RoundStatus,
  type TokenInfo,
  type TxResult,
} from './types'

const STATUS: Record<number, CircleStatus> = {
  [Status.Open]: 'Open',
  [Status.Active]: 'Active',
  [Status.Completed]: 'Completed',
  [Status.Cancelled]: 'Cancelled',
}

export const CHAIN_TOKENS: TokenInfo[] = [
  { address: CONFIG.nativeSac, symbol: 'XLM', name: 'Stellar Lumens (testnet)', isDemo: false, recommended: true, decimals: 7 },
  { address: CONFIG.usdc.sacContractId, symbol: 'USDC', name: 'USD Coin (Circle, testnet)', isDemo: false, decimals: 7, issuer: CONFIG.usdc.issuer, faucetUrl: CONFIG.usdc.faucetUrl },
  { address: CONFIG.dusd.sacContractId, symbol: 'DUSD', name: 'Demo dollar (testnet)', isDemo: true, decimals: 7, issuer: CONFIG.dusd.issuer },
]
// Option de développement : VITE_EXTRA_TOKEN="SYMBOLE:C…" ajoute un jeton SAC de test (ex. pour une recette).
const extra = (import.meta.env.VITE_EXTRA_TOKEN as string | undefined)?.split(':')
if (extra && extra.length === 2) {
  CHAIN_TOKENS.push({ address: extra[1], symbol: extra[0], name: `${extra[0]} (dev test token)`, isDemo: true })
}

const server = new rpc.Server(CONFIG.rpcUrl)

/** Déballe un Result<T> des bindings ; lève la ContractError correspondante sur Err. */
function unwrap<T>(r: { isOk(): boolean; unwrap(): T; unwrapErr(): { message?: string } }): T {
  if (r.isOk()) return r.unwrap()
  const name = r.unwrapErr().message ?? ''
  throw new ContractError(Object.values(CONTRACT_ERROR_BY_NUMBER).includes(name as ContractErrorCode) ? (name as ContractErrorCode) : 'Unknown')
}

function toArgs(i: CreateCircleInput) {
  return {
    creator: i.creator,
    token: i.token,
    contribution: i.contribution,
    max_members: i.maxMembers,
    period: BigInt(i.period),
    grace: BigInt(i.grace),
    guarantee_mult: i.guaranteeMult,
    order_mode: 0,
  }
}

/**
 * Client RÉEL : lectures par simulation, écritures signées par le portefeuille connecté
 * (Stellar Wallets Kit ou compte de test local) et envoyées au testnet.
 */
export class ChainContract implements ContractClient {
  readonly mode = 'chain' as const
  readonly tokens = CHAIN_TOKENS
  private listeners = new Set<() => void>()

  private reader() {
    return new Client({
      contractId: CONFIG.contractId,
      networkPassphrase: CONFIG.networkPassphrase,
      rpcUrl: CONFIG.rpcUrl,
      publicKey: CONFIG.readSource,
    })
  }

  private writer(who: Addr) {
    const signer = getSigner()
    if (!signer || signer.address !== who) throw new ContractError('NotAuthorized')
    return new Client({
      contractId: CONFIG.contractId,
      networkPassphrase: CONFIG.networkPassphrase,
      rpcUrl: CONFIG.rpcUrl,
      publicKey: who,
      signTransaction: async (xdr: string) => ({
        signedTxXdr: await signer.signTransaction(xdr, CONFIG.networkPassphrase),
        signerAddress: who,
      }),
    })
  }

  private emit() {
    this.listeners.forEach((l) => l())
  }
  subscribe(l: () => void) {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }

  /** Les échéances sont lues du contrat ; ceci ne sert qu'aux compte à rebours affichés. */
  async now() {
    return Math.floor(Date.now() / 1000)
  }

  // ---------- lectures ----------
  async circleCount() {
    try {
      return Number((await this.reader().circle_count()).result)
    } catch (e) {
      throw toContractError(e)
    }
  }

  private toCircle(id: number, c: RawCircle, members: Addr[]): Circle {
    return {
      id,
      creator: c.creator,
      token: c.token,
      contribution: c.contribution,
      maxMembers: c.max_members,
      period: Number(c.period),
      grace: Number(c.grace),
      guaranteeMult: c.guarantee_mult,
      orderMode: 'Join',
      status: STATUS[c.status] ?? 'Open',
      round: c.round,
      roundStart: c.status === Status.Active ? Number(c.round_start) : null,
      deficit: c.deficit,
      members,
    }
  }

  async getCircle(id: number): Promise<Circle> {
    try {
      const r = this.reader()
      const [c, m] = await Promise.all([r.get_circle({ circle_id: id }), r.get_members({ circle_id: id })])
      return this.toCircle(id, unwrap(c.result), unwrap(m.result))
    } catch (e) {
      throw toContractError(e)
    }
  }

  async listCircles(): Promise<Circle[]> {
    const n = await this.circleCount()
    const ids = Array.from({ length: n }, (_, i) => n - 1 - i) // plus récents d'abord
    return Promise.all(ids.map((i) => this.getCircle(i)))
  }

  async getMembers(id: number): Promise<Member[]> {
    try {
      const r = this.reader()
      const addrs = unwrap((await r.get_members({ circle_id: id })).result)
      return Promise.all(
        addrs.map(async (a, i) => {
          const m = unwrap((await r.get_member({ circle_id: id, member: a })).result)
          return {
            address: a,
            guaranteeBalance: m.guarantee,
            defaults: m.defaults,
            claimable: m.claimable,
            position: i,
          }
        }),
      )
    } catch (e) {
      throw toContractError(e)
    }
  }

  async getMember(id: number, who: Addr): Promise<Member | null> {
    try {
      const addrs = unwrap((await this.reader().get_members({ circle_id: id })).result)
      const m = unwrap((await this.reader().get_member({ circle_id: id, member: who })).result)
      if (!m.active && m.claimable === 0n) return null
      const idx = addrs.indexOf(who)
      return { address: who, guaranteeBalance: m.guarantee, defaults: m.defaults, claimable: m.claimable, position: idx >= 0 ? idx : null }
    } catch (e) {
      const err = toContractError(e)
      if (err.code === 'NotMember') return null
      throw err
    }
  }

  async getRoundStatus(id: number): Promise<RoundStatus> {
    try {
      const s = unwrap((await this.reader().get_round_status({ circle_id: id })).result)
      return {
        round: s.round,
        beneficiary: s.beneficiary,
        deadline: Number(s.deadline),
        graceEnd: Number(s.grace_end),
        paid: s.paid.map(([address, paid]) => ({ address, paid })),
      }
    } catch (e) {
      throw toContractError(e)
    }
  }

  async balanceOf(token: Addr, who: Addr): Promise<bigint> {
    try {
      const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), {
        fee: BASE_FEE,
        networkPassphrase: CONFIG.networkPassphrase,
      })
        .addOperation(new Contract(token).call('balance', new Address(who).toScVal()))
        .setTimeout(30)
        .build()
      const sim = await server.simulateTransaction(tx)
      if (rpc.Api.isSimulationError(sim)) return 0n
      return BigInt(scValToNative(sim.result!.retval))
    } catch (e) {
      throw toContractError(e)
    }
  }

  // ---------- écritures ----------
  private async send<T>(who: Addr, build: (c: Client) => Promise<{ signAndSend: (o?: object) => Promise<unknown> }>, pick: (result: unknown) => T): Promise<TxResult<T>> {
    try {
      const tx = await build(this.writer(who))
      const sent = (await tx.signAndSend()) as {
        result: unknown
        sendTransactionResponse?: { hash?: string }
        getTransactionResponse?: { txHash?: string }
      }
      const hash = sent.getTransactionResponse?.txHash ?? sent.sendTransactionResponse?.hash ?? ''
      this.emit()
      setTimeout(() => this.emit(), 5000) // le RPC de lecture peut avoir un ledger de retard
      return {
        hash,
        value: pick(sent.result),
        simulated: false,
        explorerUrl: hash ? `${CONFIG.explorerTxUrl}${hash}` : undefined,
      }
    } catch (e) {
      throw toContractError(e)
    }
  }

  async estimateFee(op: 'create' | 'join', arg: CreateCircleInput | { id: number; who: Addr }): Promise<bigint | null> {
    try {
      const tx =
        op === 'create'
          ? await this.writer((arg as CreateCircleInput).creator).create_circle(toArgs(arg as CreateCircleInput))
          : await this.writer((arg as { who: Addr }).who).join({ circle_id: (arg as { id: number }).id, member: (arg as { who: Addr }).who })
      // `built.fee` = frais de base + frais de ressources de la simulation (dont la location du stockage)
      return BigInt(tx.built?.fee ?? '0') || null
    } catch {
      return null
    }
  }

  createCircle(i: CreateCircleInput) {
    return this.send(
      i.creator,
      (c) =>
        c.create_circle(toArgs(i)),
      (r) => unwrap(r as Parameters<typeof unwrap<number>>[0]),
    )
  }
  join(id: number, who: Addr) {
    return this.send(who, (c) => c.join({ circle_id: id, member: who }), () => undefined)
  }
  leave(id: number, who: Addr) {
    return this.send(who, (c) => c.leave({ circle_id: id, member: who }), () => undefined)
  }
  cancel(id: number, who: Addr) {
    return this.send(who, (c) => c.cancel({ circle_id: id }), () => undefined)
  }
  start(id: number, who: Addr) {
    return this.send(who, (c) => c.start({ circle_id: id, caller: who }), () => undefined)
  }
  contribute(id: number, who: Addr) {
    return this.send(who, (c) => c.contribute({ circle_id: id, member: who }), () => undefined)
  }
  settleRound(id: number, who?: Addr) {
    const w = who ?? getSigner()?.address
    if (!w) return Promise.reject(new ContractError('NotAuthorized'))
    return this.send(w, (c) => c.settle_round({ circle_id: id }), () => undefined)
  }
  claim(id: number, who: Addr) {
    return this.send(who, (c) => c.claim({ circle_id: id, member: who }), (r) => unwrap(r as Parameters<typeof unwrap<bigint>>[0]))
  }
  extendTtl(id: number) {
    const w = getSigner()?.address
    if (!w) return Promise.reject(new ContractError('NotAuthorized'))
    return this.send(w, (c) => c.extend_ttl({ circle_id: id }), () => undefined)
  }
}
