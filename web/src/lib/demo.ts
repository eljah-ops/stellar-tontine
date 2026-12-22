import type { ContractClient } from '../contract/client'
import { CONFIG } from '../config'
import { describeError, toContractError } from './errors'
import { fundWithFriendbot } from './account'
import { setSigner, getSigner, type Signer } from '../wallet/signer'

/**
 * Démo guidée en direct sur le testnet : trois comptes jetables générés dans le navigateur
 * (vous + deux « amis » fictifs), un vrai cercle de 3 en XLM avec un défaut volontaire d'un ami.
 * Les clés restent dans sessionStorage ; elles ne servent que sur le testnet.
 */
export const STEP_IDS = ['fund', 'create', 'joinA', 'joinB', 'start', 'payMe', 'payA', 'wait', 'settle', 'claim'] as const
export type StepId = (typeof STEP_IDS)[number]
export type Role = 'me' | 'a' | 'b'

export interface StepState {
  status: 'pending' | 'running' | 'done' | 'error'
  hash?: string
  url?: string
  /** Complément (clé de dictionnaire + paramètres) affiché sous l'étape une fois faite. */
  note?: { key: string; params?: Record<string, string | number> }
  error?: string
}

export interface DemoResult {
  defaultsB: number
  guaranteeB: bigint
  claimed: bigint
}

export interface DemoState {
  secrets: Record<Role, string>
  addrs: Record<Role, string>
  circleId: number | null
  steps: Record<StepId, StepState>
  result: DemoResult | null
  /** Échéance de la fin du délai de grâce (s Unix), pour le compte à rebours. */
  graceEnd: number | null
}

const KEY = 'cercle.demo'
const CONTRIBUTION = 10_000_000n // 1 XLM
const MEMBERS = 3
const PERIOD = 60
const GRACE = 30

const emptySteps = () => Object.fromEntries(STEP_IDS.map((id) => [id, { status: 'pending' } as StepState])) as Record<StepId, StepState>

/** Sérialisation : les bigint passent par des chaînes. */
const ser = (s: DemoState) => JSON.stringify(s, (_k, v) => (typeof v === 'bigint' ? `bigint:${v}` : v))
const de = (raw: string): DemoState =>
  JSON.parse(raw, (_k, v) => (typeof v === 'string' && v.startsWith('bigint:') ? BigInt(v.slice(7)) : v))

export function loadSaved(): DemoState | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const s = de(raw)
    // une étape restée « en cours » après un rechargement est à refaire
    for (const id of STEP_IDS) if (s.steps[id].status === 'running') s.steps[id] = { status: 'pending' }
    return s
  } catch {
    return null
  }
}

export function clearSaved() {
  sessionStorage.removeItem(KEY)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class DemoRunner {
  state: DemoState | null = loadSaved()
  running = false
  /** Secondes restantes avant la fin du délai de grâce, pendant l'attente. */
  waitLeft: number | null = null
  fatal: string | null = null
  private stopFlag = false
  private listeners = new Set<() => void>()
  /** Signataire de l'utilisateur, rendu à la fin de la démo. */
  private previousSigner: Signer | null = null

  constructor(private client: ContractClient) {}

  subscribe(l: () => void) {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }
  private emit() {
    if (this.state) sessionStorage.setItem(KEY, ser(this.state))
    this.listeners.forEach((l) => l())
  }

  /** Génère trois comptes jetables (aucune clé n'est envoyée nulle part). */
  async prepare() {
    if (this.state) return
    const { Keypair } = await import('tontine-client')
    const kps = { me: Keypair.random(), a: Keypair.random(), b: Keypair.random() }
    this.state = {
      secrets: { me: kps.me.secret(), a: kps.a.secret(), b: kps.b.secret() },
      addrs: { me: kps.me.publicKey(), a: kps.a.publicKey(), b: kps.b.publicKey() },
      circleId: null,
      steps: emptySteps(),
      result: null,
      graceEnd: null,
    }
    this.emit()
  }

  reset() {
    this.stop()
    this.state = null
    this.fatal = null
    this.waitLeft = null
    clearSaved()
    this.emit()
  }

  stop() {
    this.stopFlag = true
  }

  get finished() {
    return !!this.state && STEP_IDS.every((id) => this.state!.steps[id].status === 'done')
  }

  private patch(id: StepId, p: StepState) {
    this.state!.steps[id] = p
    this.emit()
  }

  /** Exécute `fn` en signant avec le compte du rôle donné. */
  private async as<T>(role: Role, fn: (who: string) => Promise<T>): Promise<T> {
    const { Keypair, TransactionBuilder } = await import('tontine-client')
    const kp = Keypair.fromSecret(this.state!.secrets[role])
    setSigner({
      address: kp.publicKey(),
      signTransaction: async (xdr, passphrase) => {
        const tx = TransactionBuilder.fromXDR(xdr, passphrase)
        tx.sign(kp)
        return tx.toXDR()
      },
    })
    return fn(kp.publicKey())
  }

  /** Lance ou reprend la démo à la première étape non terminée. */
  async run() {
    if (this.running) return
    await this.prepare()
    this.running = true
    this.stopFlag = false
    this.fatal = null
    this.previousSigner = getSigner()
    this.emit()
    try {
      for (const id of STEP_IDS) {
        if (this.stopFlag) break
        if (this.state!.steps[id].status === 'done') continue
        this.patch(id, { status: 'running' })
        try {
          const done = await this.step(id)
          this.patch(id, { status: 'done', ...done })
        } catch (e) {
          if (this.stopFlag) {
            this.patch(id, { status: 'pending' }) // arrêt demandé : l'étape sera refaite à la reprise
          } else {
            this.patch(id, { status: 'error', error: describeError(e) })
          }
          break
        }
      }
    } finally {
      this.running = false
      this.waitLeft = null
      setSigner(this.previousSigner)
      this.emit()
    }
  }

  private async step(id: StepId): Promise<Partial<StepState>> {
    const s = this.state!
    const c = this.client
    const cid = () => {
      if (s.circleId === null) throw new Error('cercle introuvable')
      return s.circleId
    }
    switch (id) {
      case 'fund': {
        for (const role of ['me', 'a', 'b'] as const) {
          if (this.stopFlag) throw new Error('stop')
          await fundWithFriendbot(s.addrs[role])
        }
        return { note: { key: 'demo.n.fund' } }
      }
      case 'create': {
        const r = await this.as('me', (who) =>
          c.createCircle({ creator: who, token: CONFIG.nativeSac, contribution: CONTRIBUTION, maxMembers: MEMBERS, period: PERIOD, grace: GRACE, guaranteeMult: 1, orderMode: 'Join' }),
        )
        s.circleId = r.value
        return { hash: r.hash, url: r.explorerUrl, note: { key: 'demo.n.create', params: { id: r.value } } }
      }
      case 'joinA':
      case 'joinB': {
        const role: Role = id === 'joinA' ? 'a' : 'b'
        const who = s.addrs[role]
        if ((await c.getCircle(cid())).members.includes(who)) return { note: { key: 'demo.n.already' } }
        const r = await this.as(role, (w) => c.join(cid(), w))
        return { hash: r.hash, url: r.explorerUrl }
      }
      case 'start': {
        if ((await c.getCircle(cid())).status !== 'Open') return { note: { key: 'demo.n.already' } }
        const r = await this.as('me', (w) => c.start(cid(), w))
        return { hash: r.hash, url: r.explorerUrl, note: { key: 'demo.n.start' } }
      }
      case 'payMe':
      case 'payA': {
        const role: Role = id === 'payMe' ? 'me' : 'a'
        const round = await c.getRoundStatus(cid())
        s.graceEnd = round.graceEnd
        if (round.paid.find((p) => p.address === s.addrs[role])?.paid) return { note: { key: 'demo.n.already' } }
        const r = await this.as(role, (w) => c.contribute(cid(), w))
        return { hash: r.hash, url: r.explorerUrl, note: id === 'payA' ? { key: 'demo.n.payA' } : undefined }
      }
      case 'wait': {
        const round = await c.getRoundStatus(cid())
        s.graceEnd = round.graceEnd
        // on attend la fin du délai de grâce : l'ami 2 n'a pas payé, le tour ne peut pas se clôturer avant
        for (;;) {
          if (this.stopFlag) throw new Error('stop')
          const left = round.graceEnd - Math.floor(Date.now() / 1000)
          this.waitLeft = Math.max(0, left)
          this.emit()
          if (left <= 0) break
          await sleep(1000)
        }
        return { note: { key: 'demo.n.wait' } }
      }
      case 'settle': {
        if ((await c.getCircle(cid())).round >= 1) return { note: { key: 'demo.n.already' } }
        // l'horloge du ledger peut avoir quelques secondes de retard sur celle du navigateur
        for (let i = 0; ; i++) {
          try {
            const r = await this.as('me', () => c.settleRound(cid()))
            const m = await c.getMember(cid(), s.addrs.b)
            s.result = { defaultsB: m?.defaults ?? 1, guaranteeB: m?.guaranteeBalance ?? 0n, claimed: 0n }
            return { hash: r.hash, url: r.explorerUrl, note: { key: 'demo.n.settle', params: { defaults: s.result.defaultsB } } }
          } catch (e) {
            if (toContractError(e).code !== 'RoundNotOver' || i >= 8 || this.stopFlag) throw e
            await sleep(4000)
          }
        }
      }
      case 'claim': {
        const m = await c.getMember(cid(), s.addrs.me)
        if (!m || m.claimable <= 0n) return { note: { key: 'demo.n.already' } }
        const r = await this.as('me', (w) => c.claim(cid(), w))
        if (s.result) s.result.claimed = r.value
        return { hash: r.hash, url: r.explorerUrl, note: { key: 'demo.n.claim' } }
      }
    }
  }
}
