import { CONFIG } from '../config'
import { t } from '../i18n'
import { CONTRACT_ERROR_BY_NUMBER, ContractError } from '../contract/types'

const CONTRACT_ID_RE = /contract:\s*(C[A-Z2-7]{55})/g

/** Contrat d'où vient une erreur `Error(Contract, #n)` : celui de la tontine ou un contrat jeton (SAC). */
function errorOrigin(msg: string, code: string): 'tontine' | 'token' | 'unknown' {
  // l'événement de diagnostic le plus récent qui porte l'erreur nomme le contrat fautif
  const re = new RegExp(`contract:\\s*(C[A-Z2-7]{55})[^\\n]*Error\\(Contract, #${code}\\)`)
  const m = re.exec(msg)
  if (m) return m[1] === CONFIG.contractId ? 'tontine' : 'token'
  const ids = [...msg.matchAll(CONTRACT_ID_RE)].map((x) => x[1])
  if (ids.length && ids.every((id) => id !== CONFIG.contractId)) return 'token'
  return 'unknown'
}

/** Convertit n'importe quelle erreur du SDK / du portefeuille / du réseau en ContractError. */
export function toContractError(e: unknown): ContractError {
  if (e instanceof ContractError) return e
  const msg = e instanceof Error ? e.message : String(e)
  // erreurs du jeton : à reconnaître AVANT les codes numériques, qui se recoupent avec ceux de la tontine
  // loyer de stockage du testnet trop élevé : la simulation dépasse le plafond de frais du protocole
  if (/exceeds the maximum uint32/i.test(msg)) return new ContractError('Unknown', t('err.rent_too_high'))
  if (/trustline entry is missing|trustline.*missing|TrustlineMissing/i.test(msg)) return new ContractError('NoTrustline')
  if (/balance is not sufficient|insufficient balance|resulting balance is not within/i.test(msg)) return new ContractError('InsufficientBalance')
  const num = /Error\(Contract, #(\d+)\)/.exec(msg)
  if (num) {
    const origin = errorOrigin(msg, num[1])
    if (origin === 'token') return new ContractError('TokenError')
    const code = CONTRACT_ERROR_BY_NUMBER[Number(num[1])]
    return code ? new ContractError(code) : new ContractError('Unknown', t('err.contract_code', { n: num[1] }))
  }
  if (/reject|denied|cancel|declin|closed the modal|user closed/i.test(msg)) return new ContractError('Rejected')
  if (/Error\(Auth|not authorized|auth/i.test(msg) && /invalid|missing|auth/i.test(msg)) return new ContractError('NotAuthorized')
  if (/fetch|network|timeout|NetworkError|Failed to/i.test(msg)) return new ContractError('Network')
  return new ContractError('Unknown', msg || undefined)
}

/** Message lisible dans la langue courante pour toute erreur remontée à l'interface. */
export function describeError(e: unknown): string {
  const err = toContractError(e)
  return err.custom ?? t(`err.${err.code}`)
}
