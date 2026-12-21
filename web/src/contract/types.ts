/**
 * Types du contrat de tontine (docs/CADRAGE.md §4).
 * Les montants sont en « stroops » (7 décimales : 1 USDC = 10 000 000), en bigint comme i128.
 * Les temps sont en secondes Unix (u64).
 */

export type Address = string

export type CircleStatus = 'Open' | 'Active' | 'Completed' | 'Cancelled'
/** Seul « Join » (ordre d'arrivée) existe : le tirage au sort est supprimé du contrat. */
export type OrderMode = 'Join'

export interface TokenInfo {
  /** Adresse du contrat SAC du jeton. */
  address: Address
  symbol: string
  name: string
  /** Vrai pour le jeton de démonstration (jamais présenté comme de l'USDC). */
  isDemo: boolean
}

export interface Circle {
  id: number
  creator: Address
  token: Address
  /** Cotisation par membre et par tour. */
  contribution: bigint
  maxMembers: number
  /** Durée d'un tour (s). */
  period: number
  /** Délai de grâce après l'échéance (s). */
  grace: number
  /** Caution = contribution × guaranteeMult. */
  guaranteeMult: number
  orderMode: OrderMode
  status: CircleStatus
  /** Tour en cours (0..n-1) ; n'a de sens que si Active. */
  round: number
  roundStart: number | null
  /** Cumul des cotisations manquantes non couvertes par une caution. */
  deficit: bigint
  /** NB : l'id n'est pas dans le Circle du contrat ; le client l'ajoute (il vient de l'URL). */
  members: Address[]
}

export interface Member {
  address: Address
  guaranteeBalance: bigint
  /** Compteur de défauts public : sert de réputation. */
  defaults: number
  /** Montant retirable via claim(). */
  claimable: bigint
  /** Position (0-based) dans l'ordre des bénéficiaires, une fois le cercle démarré. */
  position: number | null
}

export interface RoundStatus {
  round: number
  beneficiary: Address
  /** Fin de la période de paiement. */
  deadline: number
  /** deadline + grâce : au-delà, plus de paiement possible. */
  graceEnd: number
  paid: { address: Address; paid: boolean }[]
}

export interface CreateCircleInput {
  creator: Address
  token: Address
  contribution: bigint
  maxMembers: number
  period: number
  grace: number
  guaranteeMult: number
  orderMode: OrderMode
}

/** Résultat d'une écriture : hash de transaction (simulé en mode mock). */
export interface TxResult<T = void> {
  hash: string
  value: T
  simulated: boolean
  /** Lien explorateur (absent en mode simulé). */
  explorerUrl?: string
}

/** Les 19 erreurs typées du contrat (packages/tontine-client, `Errors`) + erreurs côté client. */
export type ContractErrorCode =
  | 'CircleNotFound'
  | 'InvalidAmount'
  | 'InvalidMembers'
  | 'InvalidPeriod'
  | 'InvalidGuarantee'
  | 'NotOpen'
  | 'NotActive'
  | 'CircleFull'
  | 'CircleNotFull'
  | 'AlreadyMember'
  | 'NotMember'
  | 'CreatorCannotLeave'
  | 'NotCreator'
  | 'AlreadyPaid'
  | 'PaymentWindowClosed'
  | 'RoundNotOver'
  | 'NothingToClaim'
  | 'GuaranteeTooLow'
  | 'ContributionTooLarge'
  // côté client uniquement
  | 'InsufficientBalance'
  | 'NotAuthorized'
  | 'Network'
  | 'Rejected'
  | 'Unknown'

/** Code numérique du contrat → nom (vérifié contre `Errors` des bindings). */
export const CONTRACT_ERROR_BY_NUMBER: Record<number, ContractErrorCode> = {
  1: 'CircleNotFound', 2: 'InvalidAmount', 3: 'InvalidMembers', 4: 'InvalidPeriod', 5: 'InvalidGuarantee',
  6: 'NotOpen', 7: 'NotActive', 8: 'CircleFull', 9: 'CircleNotFull', 10: 'AlreadyMember', 11: 'NotMember',
  12: 'CreatorCannotLeave', 13: 'NotCreator', 14: 'AlreadyPaid', 15: 'PaymentWindowClosed', 16: 'RoundNotOver',
  17: 'NothingToClaim', 18: 'GuaranteeTooLow', 19: 'ContributionTooLarge',
}

/** Messages français pour chaque code. */
export const ERROR_MESSAGES: Record<ContractErrorCode, string> = {
  CircleNotFound: "Ce cercle n'existe pas.",
  InvalidAmount: 'La cotisation doit être positive.',
  InvalidMembers: 'Un cercle compte entre 3 et 12 membres.',
  InvalidPeriod: 'Un tour dure de 1 minute à 365 jours, et le délai de grâce de 30 secondes à 365 jours.',
  InvalidGuarantee: 'La caution ne peut pas dépasser (nombre de membres − 1) × la cotisation.',
  NotOpen: "Ce cercle n'accepte plus de changement : il a déjà démarré, été annulé ou terminé.",
  NotActive: "Ce cercle n'a pas de tour en cours.",
  CircleFull: 'Ce cercle est complet.',
  CircleNotFull: 'Le cercle doit être complet pour démarrer.',
  AlreadyMember: 'Vous êtes déjà membre de ce cercle.',
  NotMember: "Ce compte n'est pas membre de ce cercle.",
  CreatorCannotLeave: "Le créateur ne peut pas quitter son cercle : il peut l'annuler.",
  NotCreator: 'Seul le créateur du cercle peut faire cela.',
  AlreadyPaid: 'Vous avez déjà cotisé pour ce tour.',
  PaymentWindowClosed: 'La fenêtre de paiement de ce tour est fermée.',
  RoundNotOver: "Le tour n'est pas terminé : des cotisations sont encore attendues avant la fin du délai de grâce.",
  NothingToClaim: "Rien à retirer pour l'instant.",
  GuaranteeTooLow: 'La caution minimale est de 1 × la cotisation.',
  ContributionTooLarge: 'La cotisation dépasse le plafond autorisé (100 000 000 jetons par tour).',
  InsufficientBalance: 'Solde insuffisant pour ce paiement.',
  NotAuthorized: "Action non autorisée : seul le compte concerné peut la signer.",
  Network: 'Réseau indisponible. Vérifiez votre connexion et réessayez.',
  Rejected: 'Opération annulée dans le portefeuille.',
  Unknown: 'Erreur inattendue.',
}

export class ContractError extends Error {
  readonly code: ContractErrorCode
  constructor(code: ContractErrorCode, message?: string) {
    super(message ?? ERROR_MESSAGES[code])
    this.name = 'ContractError'
    this.code = code
  }
}
