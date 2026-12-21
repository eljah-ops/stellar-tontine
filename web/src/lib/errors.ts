import { ContractError } from '../contract/types'

/** Message lisible, en français, pour toute erreur remontée à l'interface. */
export function describeError(e: unknown): string {
  if (e instanceof ContractError) return e.message
  if (e instanceof Error) {
    if (/reject|denied|cancel|declin/i.test(e.message)) return 'Opération annulée dans le portefeuille.'
    return e.message
  }
  return 'Une erreur inattendue est survenue.'
}
