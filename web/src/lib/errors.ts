import { CONTRACT_ERROR_BY_NUMBER, ContractError, ERROR_MESSAGES } from '../contract/types'

/** Convertit n'importe quelle erreur du SDK / du portefeuille / du réseau en ContractError. */
export function toContractError(e: unknown): ContractError {
  if (e instanceof ContractError) return e
  const msg = e instanceof Error ? e.message : String(e)
  const num = /Error\(Contract, #(\d+)\)/.exec(msg)
  if (num) {
    const code = CONTRACT_ERROR_BY_NUMBER[Number(num[1])]
    return code ? new ContractError(code) : new ContractError('Unknown', `Le contrat a refusé l'opération (code ${num[1]}).`)
  }
  if (/reject|denied|cancel|declin|closed the modal|user closed/i.test(msg)) return new ContractError('Rejected')
  if (/Error\(Auth|not authorized|auth/i.test(msg) && /invalid|missing|auth/i.test(msg)) return new ContractError('NotAuthorized')
  if (/fetch|network|timeout|NetworkError|Failed to/i.test(msg)) return new ContractError('Network')
  return new ContractError('Unknown', msg || ERROR_MESSAGES.Unknown)
}

/** Message lisible, en français, pour toute erreur remontée à l'interface. */
export function describeError(e: unknown): string {
  return toContractError(e).message
}
