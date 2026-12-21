import type { Circle, CircleStatus, TokenInfo } from '../contract/types'
import { formatAmount } from './format'

export const STATUS_LABEL: Record<CircleStatus, string> = {
  Open: 'Ouvert',
  Active: 'En cours',
  Completed: 'Terminé',
  Cancelled: 'Annulé',
}
export const STATUS_CLASS: Record<CircleStatus, string> = {
  Open: 'chip-open',
  Active: 'chip-active',
  Completed: 'chip-done',
  Cancelled: 'chip-cancel',
}

export const circleName = (c: Pick<Circle, 'id'>) => `Cercle n°${c.id + 1}`

export function tokenOf(tokens: TokenInfo[], address: string): TokenInfo {
  return tokens.find((t) => t.address === address) ?? { address, symbol: `jeton ${address.slice(0, 4)}…${address.slice(-4)}`, name: 'Jeton non répertorié', isDemo: false }
}

export const money = (v: bigint, t: TokenInfo) => `${formatAmount(v)}\u00a0${t.symbol}`
export const guaranteeOf = (c: Circle) => c.contribution * BigInt(c.guaranteeMult)
export const potOf = (c: Circle) => c.contribution * BigInt(c.maxMembers)
