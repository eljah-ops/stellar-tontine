use soroban_sdk::{contracttype, Address, Vec};

/// Ordre de passage des bénéficiaires.
/// Une seule variante pour l'instant (le tirage au sort a été retiré) ; l'enum est
/// conservé pour que la signature de `create_circle` et les bindings restent stables.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum OrderMode {
    /// Ordre d'arrivée dans le cercle (déterministe).
    Join = 0,
}
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    Open = 0,
    Active = 1,
    Completed = 2,
    Cancelled = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Circle {
    pub creator: Address,
    pub token: Address,
    pub contribution: i128,
    pub max_members: u32,
    /// Durée d'un tour avant échéance (secondes).
    pub period: u64,
    /// Délai de grâce après l'échéance (secondes).
    pub grace: u64,
    pub guarantee_mult: u32,
    pub order_mode: OrderMode,
    pub status: Status,
    /// Tour courant (0-indexé), significatif quand `Active`.
    pub round: u32,
    /// Début du tour courant (timestamp ledger, secondes).
    pub round_start: u64,
    /// Total cumulé des cotisations non couvertes (cagnottes réduites).
    pub deficit: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Member {
    /// Membre actuellement dans le cercle.
    pub active: bool,
    /// Caution restante détenue par le contrat.
    pub guarantee: i128,
    /// Compteur public de défauts de paiement.
    pub defaults: u32,
    /// Montant retirable via `claim`.
    pub claimable: i128,
    /// Dernier tour payé + 1 (0 = jamais payé).
    pub paid_round: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RoundStatus {
    pub round: u32,
    pub beneficiary: Address,
    /// Échéance de paiement (début + période).
    pub deadline: u64,
    /// Fin de la grâce : dernier instant où `contribute` est accepté.
    pub grace_end: u64,
    pub paid: Vec<(Address, bool)>,
}
