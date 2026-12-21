import { ContractError, type ContractErrorCode } from '../contract/types'

/** Table codes d'erreur → messages français. À compléter avec les 17 codes typés du contrat (liste d'Ibrahima). */
export const ERROR_MESSAGES: Record<ContractErrorCode, string> = {
  NotFound: "Ce cercle n'existe pas.",
  NotOpen: "Ce cercle n'accepte plus de changements d'inscription.",
  NotActive: "Ce cercle n'a pas de tour en cours.",
  Full: 'Ce cercle est complet.',
  NotFull: 'Le cercle doit être complet pour démarrer.',
  AlreadyMember: 'Vous êtes déjà membre de ce cercle.',
  NotMember: "Ce compte n'est pas membre de ce cercle.",
  AlreadyPaid: 'Vous avez déjà cotisé pour ce tour.',
  WindowClosed: 'La fenêtre de paiement de ce tour est fermée.',
  TooEarly: "Le tour n'est pas terminé : des cotisations sont encore attendues.",
  NotCreator: 'Seul le créateur peut faire cela.',
  NothingToClaim: "Rien à retirer pour l'instant.",
  InvalidParams: 'Paramètres invalides.',
  Network: 'Réseau indisponible. Réessayez dans un instant.',
  Rejected: 'Opération annulée dans le portefeuille.',
  InsufficientBalance: 'Solde insuffisant pour ce paiement.',
  Unknown: 'Erreur inconnue du contrat.',
}

/** Message lisible, en français, pour toute erreur remontée à l'interface. */
export function describeError(e: unknown): string {
  if (e instanceof ContractError) return e.message || ERROR_MESSAGES[e.code]
  if (e instanceof Error) {
    if (/reject|denied|cancel|declin/i.test(e.message)) return ERROR_MESSAGES.Rejected
    const code = /Error\(Contract, #(\d+)\)/.exec(e.message)
    if (code) return `Le contrat a refusé l'opération (code ${code[1]}).`
    return e.message
  }
  return 'Une erreur inattendue est survenue.'
}
