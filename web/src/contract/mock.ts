import type { ContractClient, SimulatedControls } from './client'
import {
  ContractError,
  type Address,
  type Circle,
  type CreateCircleInput,
  type Member,
  type RoundStatus,
  type TokenInfo,
  type TxResult,
} from './types'

/**
 * Implémentation SIMULÉE du contrat, en mémoire (aucune transaction, aucune blockchain).
 * Elle reproduit les règles de docs/CADRAGE.md §4 pour que les écrans soient développés
 * contre le même comportement que le vrai contrat. Les données disparaissent au rechargement.
 */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** Adresse factice d'allure Stellar (jamais une vraie clé), déterministe. */
function fakeAddress(prefix: 'G' | 'C', seed: number): Address {
  let x = (seed * 0x9e3779b1) >>> 0
  let out = prefix
  for (let i = 0; i < 55; i++) {
    // mulberry32
    x = (x + 0x6d2b79f5) >>> 0
    let t = x
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    out += B32[((t ^ (t >>> 14)) >>> 0) % 32]
  }
  return out
}

export const DEMO_ACCOUNTS: { address: Address; alias: string }[] = [
  'Awa',
  'Moussa',
  'Fatou',
  'Ibrahima',
  'Khady',
  'Cheikh',
  'Mariama',
  'Ousmane',
  'Aminata',
  'Seydou',
  'Ndeye Marième Thiam-Diallo',
  'Boubacar',
  'Yacine',
].map((alias, i) => ({ alias, address: fakeAddress('G', i + 1) }))

export const MOCK_TOKENS: TokenInfo[] = [
  { address: fakeAddress('C', 101), symbol: 'DUSD', name: 'Dollar de démonstration', isDemo: true },
  { address: fakeAddress('C', 102), symbol: 'USDC', name: 'USDC (Circle, testnet)', isDemo: false },
]

const UNIT = 10_000_000n
/** Plafond de cotisation : valeur provisoire, à aligner sur « Interface gelée » (PROGRESS.md) dès qu'Ibrahima la publie. */
export const MAX_CONTRIBUTION = 1_000_000n * UNIT
export const toStroops = (n: number): bigint => BigInt(Math.round(n * 1e7))

interface MemberState {
  address: Address
  guarantee: bigint
  defaults: number
  claimable: bigint
}
interface CircleState extends Omit<Circle, 'members'> {
  members: MemberState[]
  order: Address[]
  /** Pour chaque tour, les adresses ayant payé. */
  paid: Set<Address>
  deficit: bigint
}

const DAY = 86_400

export class MockContract implements ContractClient, SimulatedControls {
  readonly mode = 'mock' as const
  readonly tokens = MOCK_TOKENS

  private circles: CircleState[] = []
  private balances = new Map<string, bigint>()
  private offset = 0
  private listeners = new Set<() => void>()
  private txCounter = 0

  constructor(seed = true) {
    for (const a of DEMO_ACCOUNTS) {
      for (const t of MOCK_TOKENS) this.balances.set(`${t.address}:${a.address}`, 5_000n * UNIT)
    }
    if (seed) this.seed()
  }

  // ---------- horloge ----------
  private t(): number {
    return Math.floor(Date.now() / 1000) + this.offset
  }
  async now() {
    return this.t()
  }
  advanceTime(seconds: number) {
    this.offset += seconds
    this.emit()
  }
  faucet(token: Address, who: Address, amount: bigint) {
    this.setBal(token, who, this.bal(token, who) + amount)
    this.emit()
  }

  // ---------- utilitaires ----------
  private bal(token: Address, who: Address) {
    return this.balances.get(`${token}:${who}`) ?? 0n
  }
  private setBal(token: Address, who: Address, v: bigint) {
    this.balances.set(`${token}:${who}`, v)
  }
  private emit() {
    this.listeners.forEach((l) => l())
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private tx<T>(value: T): TxResult<T> {
    this.txCounter++
    const hex = (this.txCounter * 2654435761 + this.t()).toString(16).padStart(8, '0')
    return { hash: (hex.repeat(8)).slice(0, 64), value, simulated: true }
  }
  private async latency() {
    await new Promise((r) => setTimeout(r, 350 + Math.random() * 250))
  }
  private get(id: number): CircleState {
    const c = this.circles[id]
    if (!c) throw new ContractError('NotFound', `Le cercle n°${id + 1} n'existe pas.`)
    return c
  }
  private view(c: CircleState): Circle {
    return { ...c, members: c.members.map((m) => m.address) }
  }
  private member(c: CircleState, who: Address): MemberState {
    const m = c.members.find((x) => x.address === who)
    if (!m) throw new ContractError('NotMember', "Ce compte n'est pas membre de ce cercle.")
    return m
  }
  private guaranteeOf(c: CircleState) {
    return c.contribution * BigInt(c.guaranteeMult)
  }
  private take(token: Address, who: Address, amount: bigint) {
    const b = this.bal(token, who)
    if (b < amount)
      throw new ContractError('InsufficientBalance', 'Solde insuffisant pour ce paiement.')
    this.setBal(token, who, b - amount)
  }

  // ---------- lectures ----------
  async circleCount() {
    await this.latency()
    return this.circles.length
  }
  async listCircles() {
    await this.latency()
    return this.circles.map((c) => this.view(c))
  }
  async getCircle(id: number) {
    await this.latency()
    return this.view(this.get(id))
  }
  async getMembers(id: number): Promise<Member[]> {
    await this.latency()
    const c = this.get(id)
    return c.members.map((m) => ({
      address: m.address,
      guaranteeBalance: m.guarantee,
      defaults: m.defaults,
      claimable: m.claimable,
      position: c.order.length ? c.order.indexOf(m.address) : null,
    }))
  }
  async getMember(id: number, who: Address) {
    const all = await this.getMembers(id)
    return all.find((m) => m.address === who) ?? null
  }
  async getRoundStatus(id: number): Promise<RoundStatus> {
    await this.latency()
    const c = this.get(id)
    if (c.status !== 'Active' || c.roundStart === null)
      throw new ContractError('NotActive', "Ce cercle n'a pas de tour en cours.")
    return {
      round: c.round,
      beneficiary: c.order[c.round],
      deadline: c.roundStart + c.period,
      graceEnd: c.roundStart + c.period + c.grace,
      paid: c.order.map((a) => ({ address: a, paid: c.paid.has(a) })),
    }
  }
  async balanceOf(token: Address, who: Address) {
    return this.bal(token, who)
  }

  // ---------- écritures ----------
  async createCircle(i: CreateCircleInput) {
    await this.latency()
    return this.tx(this.createSync(i))
  }
  private createSync(i: CreateCircleInput): number {
    if (i.maxMembers < 3 || i.maxMembers > 12)
      throw new ContractError('InvalidParams', 'Un cercle compte entre 3 et 12 membres.')
    if (i.contribution <= 0n)
      throw new ContractError('InvalidParams', 'La cotisation doit être positive.')
    if (i.period < 60) throw new ContractError('InvalidParams', 'Un tour dure au moins 1 minute.')
    if (i.contribution > MAX_CONTRIBUTION)
      throw new ContractError('InvalidParams', `La cotisation dépasse le plafond autorisé (${MAX_CONTRIBUTION / UNIT} par tour).`)
    if (i.guaranteeMult < 1)
      throw new ContractError('InvalidParams', 'La caution minimale est de 1 × la cotisation.')
    if (i.guaranteeMult < 0 || i.guaranteeMult > i.maxMembers - 1)
      throw new ContractError('InvalidParams', 'Caution trop élevée pour ce nombre de membres.')
    const c: CircleState = {
      id: this.circles.length,
      creator: i.creator,
      token: i.token,
      contribution: i.contribution,
      maxMembers: i.maxMembers,
      period: i.period,
      grace: i.grace,
      guaranteeMult: i.guaranteeMult,
      orderMode: i.orderMode,
      status: 'Open',
      round: 0,
      roundStart: null,
      members: [],
      order: [],
      paid: new Set(),
      deficit: 0n,
    }
    this.take(c.token, i.creator, this.guaranteeOf(c))
    c.members.push({ address: i.creator, guarantee: this.guaranteeOf(c), defaults: 0, claimable: 0n })
    this.circles.push(c)
    this.emit()
    return c.id
  }

  async join(id: number, who: Address) {
    await this.latency()
    this.joinSync(id, who)
    return this.tx(undefined)
  }
  private joinSync(id: number, who: Address) {
    const c = this.get(id)
    if (c.status !== 'Open') throw new ContractError('NotOpen', "Ce cercle n'accepte plus de membres.")
    if (c.members.length >= c.maxMembers) throw new ContractError('Full', 'Ce cercle est complet.')
    if (c.members.some((m) => m.address === who))
      throw new ContractError('AlreadyMember', 'Vous êtes déjà membre de ce cercle.')
    this.take(c.token, who, this.guaranteeOf(c))
    c.members.push({ address: who, guarantee: this.guaranteeOf(c), defaults: 0, claimable: 0n })
    this.emit()
  }

  async leave(id: number, who: Address) {
    await this.latency()
    const c = this.get(id)
    if (c.status !== 'Open') throw new ContractError('NotOpen', 'Le cercle a déjà démarré : on ne peut plus le quitter.')
    const m = this.member(c, who)
    if (who === c.creator)
      throw new ContractError('InvalidParams', "Le créateur n'écrit pas « quitter » : il annule le cercle.")
    m.claimable += m.guarantee
    c.members = c.members.filter((x) => x !== m)
    // la caution reste réclamable : on garde une trace hors liste
    this.orphans.push({ circle: id, m: { ...m, guarantee: 0n } })
    this.emit()
    return this.tx(undefined)
  }
  /** Membres partis dont la caution attend un claim (seul claim() les voit). */
  private orphans: { circle: number; m: MemberState }[] = []

  async cancel(id: number, who: Address) {
    await this.latency()
    const c = this.get(id)
    if (who !== c.creator) throw new ContractError('NotCreator', "Seul le créateur peut annuler le cercle.")
    if (c.status !== 'Open') throw new ContractError('NotOpen', 'Seul un cercle ouvert peut être annulé.')
    for (const m of c.members) {
      m.claimable += m.guarantee
      m.guarantee = 0n
    }
    c.status = 'Cancelled'
    this.emit()
    return this.tx(undefined)
  }

  async start(id: number, who: Address) {
    await this.latency()
    this.startSync(id, who)
    return this.tx(undefined)
  }
  private startSync(id: number, who: Address) {
    const c = this.get(id)
    this.member(c, who)
    if (c.status !== 'Open') throw new ContractError('NotOpen', 'Ce cercle a déjà démarré.')
    if (c.members.length < c.maxMembers)
      throw new ContractError('NotFull', 'Le cercle doit être complet pour démarrer.')
    const order = c.members.map((m) => m.address)
    c.order = order
    c.status = 'Active'
    c.round = 0
    c.roundStart = this.t()
    c.paid = new Set()
    this.emit()
  }

  async contribute(id: number, who: Address) {
    await this.latency()
    this.contributeSync(id, who)
    return this.tx(undefined)
  }
  private contributeSync(id: number, who: Address) {
    const c = this.get(id)
    this.member(c, who)
    if (c.status !== 'Active' || c.roundStart === null)
      throw new ContractError('NotActive', "Ce cercle n'est pas en cours.")
    if (c.paid.has(who)) throw new ContractError('AlreadyPaid', 'Vous avez déjà cotisé pour ce tour.')
    if (this.t() >= c.roundStart + c.period + c.grace)
      throw new ContractError('WindowClosed', 'La fenêtre de paiement de ce tour est fermée.')
    this.take(c.token, who, c.contribution)
    c.paid.add(who)
    this.emit()
  }

  async settleRound(id: number) {
    await this.latency()
    this.settleSync(id)
    return this.tx(undefined)
  }
  private settleSync(id: number) {
    const c = this.get(id)
    if (c.status !== 'Active' || c.roundStart === null)
      throw new ContractError('NotActive', "Ce cercle n'est pas en cours.")
    const allPaid = c.paid.size === c.members.length
    if (!allPaid && this.t() < c.roundStart + c.period + c.grace)
      throw new ContractError('TooEarly', "Le tour n'est pas terminé : il reste des cotisations attendues.")
    let deficit = 0n
    for (const m of c.members) {
      if (c.paid.has(m.address)) continue
      m.defaults += 1
      if (m.guarantee >= c.contribution) m.guarantee -= c.contribution
      else deficit += c.contribution
    }
    c.deficit += deficit
    const pot = c.contribution * BigInt(c.members.length) - deficit
    this.member(c, c.order[c.round]).claimable += pot
    c.round += 1
    c.paid = new Set()
    if (c.round >= c.members.length) {
      c.status = 'Completed'
      c.roundStart = null
      for (const m of c.members) {
        m.claimable += m.guarantee
        m.guarantee = 0n
      }
    } else {
      c.roundStart = this.t()
    }
    this.emit()
  }

  async extendTtl(id: number) {
    await this.latency()
    this.get(id)
    return this.tx(undefined)
  }

  async claim(id: number, who: Address) {
    await this.latency()
    const c = this.get(id)
    const m = c.members.find((x) => x.address === who)
    const orphan = this.orphans.find((o) => o.circle === id && o.m.address === who)
    const target = m ?? orphan?.m
    if (!target) throw new ContractError('NotMember', "Ce compte n'est pas membre de ce cercle.")
    const amount = target.claimable
    if (amount <= 0n) throw new ContractError('NothingToClaim', "Rien à retirer pour l'instant.")
    target.claimable = 0n // effets avant interaction
    this.setBal(c.token, who, this.bal(c.token, who) + amount)
    if (orphan && !m) this.orphans = this.orphans.filter((o) => o !== orphan)
    this.emit()
    return this.tx(amount)
  }

  // ---------- données de départ ----------
  private seed() {
    const [awa, moussa, fatou, ibra, khady, cheikh, mariama, ousmane, aminata, seydou, long, boubacar] =
      DEMO_ACCOUNTS.map((a) => a.address)
    const [dusd, usdc] = MOCK_TOKENS.map((t) => t.address)
    const at = (daysAgo: number) => {
      this.offset = -Math.round(daysAgo * DAY)
    }
    const base = {
      period: 7 * DAY,
      grace: 2 * DAY,
      guaranteeMult: 2,
      orderMode: 'Join' as const,
    }

    // Cercle 1 — en cours, tour 3/5, un membre avec défauts
    at(17)
    this.createSync({ ...base, creator: awa, token: dusd, contribution: toStroops(25), maxMembers: 5 })
    for (const m of [moussa, fatou, ibra, khady]) this.joinSync(0, m)
    this.startSync(0, awa)
    for (const m of [awa, moussa, fatou, ibra, khady]) this.contributeSync(0, m)
    this.settleSync(0)
    at(10)
    for (const m of [awa, moussa, fatou, khady]) this.contributeSync(0, m) // Ibrahima ne paie pas
    this.offset = -Math.round(1.5 * DAY) // après échéance + grâce du tour 2
    this.settleSync(0)
    this.offset = 0
    this.circles[0].roundStart = this.t() - 3 * DAY
    for (const m of [awa, fatou]) this.contributeSync(0, m)

    // Cercle 2 — ouvert, 4/6, USDC testnet, mensuel
    this.offset = 0
    this.createSync({
      creator: mariama,
      token: usdc,
      contribution: toStroops(100),
      maxMembers: 6,
      period: 30 * DAY,
      grace: 3 * DAY,
      guaranteeMult: 1,
      orderMode: 'Join',
    })
    for (const m of [ousmane, aminata, seydou]) this.joinSync(1, m)

    // Cercle 3 — terminé, 3 membres
    at(40)
    this.createSync({
      creator: cheikh,
      token: dusd,
      contribution: toStroops(10),
      maxMembers: 3,
      period: 7 * DAY,
      grace: DAY,
      guaranteeMult: 1,
      orderMode: 'Join',
    })
    for (const m of [boubacar, awa]) this.joinSync(2, m)
    this.startSync(2, cheikh)
    for (let r = 0; r < 3; r++) {
      for (const m of [cheikh, boubacar, awa]) this.contributeSync(2, m)
      this.settleSync(2)
    }

    // Cercle 4 — données extrêmes : 12 places, montant énorme, nom de membre très long
    this.setBal(usdc, long, 1_000_000_000_000n * UNIT)
    this.offset = 0
    this.createSync({
      creator: long,
      token: usdc,
      contribution: toStroops(99_999.1234567),
      maxMembers: 12,
      period: 60,
      grace: 60,
      guaranteeMult: 11,
      orderMode: 'Join',
    })
  }
}
