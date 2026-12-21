use soroban_sdk::contracterror;

/// Erreurs typées du contrat (codes stables, utiles à l'interface).
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Cercle inexistant.
    CircleNotFound = 1,
    /// Montant de cotisation nul ou négatif, ou dépassement arithmétique.
    InvalidAmount = 2,
    /// Nombre de membres hors de 3..=12.
    InvalidMembers = 3,
    /// Période < 60 s ou > 365 j, ou grâce < 30 s ou > 365 j.
    InvalidPeriod = 4,
    /// Multiplicateur de caution supérieur à `max_members - 1`.
    InvalidGuarantee = 5,
    /// Le cercle n'est pas à l'état `Open`.
    NotOpen = 6,
    /// Le cercle n'est pas à l'état `Active`.
    NotActive = 7,
    /// Le cercle est complet.
    CircleFull = 8,
    /// Le cercle n'est pas complet (démarrage impossible).
    CircleNotFull = 9,
    /// Déjà membre de ce cercle.
    AlreadyMember = 10,
    /// Pas membre de ce cercle.
    NotMember = 11,
    /// Le créateur ne peut pas quitter son cercle (il doit l'annuler).
    CreatorCannotLeave = 12,
    /// Seul le créateur peut effectuer cette action.
    NotCreator = 13,
    /// Cotisation déjà versée pour ce tour.
    AlreadyPaid = 14,
    /// Fenêtre de paiement du tour terminée.
    PaymentWindowClosed = 15,
    /// Le tour n'est pas terminé (échéance + grâce non dépassées et tous n'ont pas payé).
    RoundNotOver = 16,
    /// Rien à retirer.
    NothingToClaim = 17,
    /// Caution minimale : `guarantee_mult` doit être au moins 1.
    GuaranteeTooLow = 18,
    /// Cotisation supérieure au plafond `MAX_CONTRIBUTION`.
    ContributionTooLarge = 19,
}
