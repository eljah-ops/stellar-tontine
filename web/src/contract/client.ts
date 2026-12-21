import type {
  Address,
  Circle,
  CreateCircleInput,
  Member,
  RoundStatus,
  TokenInfo,
  TxResult,
} from './types'

/**
 * Couche d'accès au contrat. Les écrans ne dépendent que de cette interface :
 * l'implémentation simulée (mock.ts) sera remplacée par les bindings générés
 * (`stellar contract bindings typescript`) sans toucher aux écrans.
 * Chaque écriture exige que `who` soit le compte connecté (require_auth côté contrat).
 */
export interface ContractClient {
  /** « mock » : simulé en mémoire ; « chain » : testnet. Affiché dans l'interface. */
  readonly mode: 'mock' | 'chain'
  readonly tokens: TokenInfo[]
  /** Heure du contrat (s Unix) : ledger réel, ou horloge simulée. */
  now(): Promise<number>

  // Lectures
  circleCount(): Promise<number>
  listCircles(): Promise<Circle[]>
  getCircle(id: number): Promise<Circle>
  getMembers(id: number): Promise<Member[]>
  getMember(id: number, who: Address): Promise<Member | null>
  getRoundStatus(id: number): Promise<RoundStatus>
  /** Solde du jeton d'un compte (pour avertir avant de cotiser). */
  balanceOf(token: Address, who: Address): Promise<bigint>

  /**
   * Frais réseau estimés (stroops, 1 XLM = 10^7) d'une écriture coûteuse, lus dans la simulation de la transaction ;
   * null si l'estimation est indisponible (simulé, compte non financé, solde du jeton insuffisant…).
   */
  estimateFee(op: 'create' | 'join', arg: CreateCircleInput | { id: number; who: Address }): Promise<bigint | null>

  // Écritures
  createCircle(input: CreateCircleInput): Promise<TxResult<number>>
  join(id: number, who: Address): Promise<TxResult>
  leave(id: number, who: Address): Promise<TxResult>
  cancel(id: number, who: Address): Promise<TxResult>
  start(id: number, who: Address): Promise<TxResult>
  contribute(id: number, who: Address): Promise<TxResult>
  settleRound(id: number): Promise<TxResult>
  claim(id: number, who: Address): Promise<TxResult<bigint>>
  /** Sans permission : prolonge la durée de vie du stockage du cercle. */
  extendTtl(id: number): Promise<TxResult>

  /** Abonnement aux changements d'état (mock : après chaque écriture). Retourne le désabonnement. */
  subscribe(listener: () => void): () => void
}

/** Réservé au client simulé : avancer l'horloge pour la démo. */
export interface SimulatedControls {
  advanceTime(seconds: number): void
  /** Crédite le compte de démonstration (faucet simulée). */
  faucet(token: Address, who: Address, amount: bigint): void
}
