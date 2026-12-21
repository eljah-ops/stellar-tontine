import type { Circle, CircleStatus, TokenInfo } from '../contract/types'
import { t } from '../i18n'
import { formatAmount } from './format'

export const statusLabel = (s: CircleStatus) => t(`status.${s}`)
export const STATUS_CLASS: Record<CircleStatus, string> = {
  Open: 'chip-open',
  Active: 'chip-active',
  Completed: 'chip-done',
  Cancelled: 'chip-cancel',
}

export const circleName = (c: Pick<Circle, 'id'>) => t('circle.name', { n: c.id })

export const money = (v: bigint, tk: TokenInfo) => `${formatAmount(v, tk.decimals ?? 7)}\u00a0${tk.symbol}`
export const guaranteeOf = (c: Circle) => c.contribution * BigInt(c.guaranteeMult)
export const potOf = (c: Circle) => c.contribution * BigInt(c.maxMembers)
