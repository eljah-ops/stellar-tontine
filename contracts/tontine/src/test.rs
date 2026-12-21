#![cfg(test)]
extern crate std;

use crate::storage::DataKey;
use crate::*;
use soroban_sdk::testutils::storage::Persistent as _;
use soroban_sdk::testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke};
use soroban_sdk::Event as _;
use soroban_sdk::{
    token::{StellarAssetClient, TokenClient},
    Address, Env, IntoVal,
};

const C: i128 = 100; // cotisation
const PERIOD: u64 = 1_000;
const GRACE: u64 = 200;
const START_BAL: i128 = 10_000;

struct T<'a> {
    env: Env,
    id: Address,
    client: TontineClient<'a>,
    token: TokenClient<'a>,
    users: std::vec::Vec<Address>,
}

fn setup<'a>(n: usize) -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let mut users = std::vec::Vec::new();
    for _ in 0..n {
        let u = Address::generate(&env);
        mint.mint(&u, &START_BAL);
        users.push(u);
    }
    T {
        env,
        id,
        client,
        token,
        users,
    }
}

impl T<'_> {
    fn create(&self, n: u32, mult: u32, mode: OrderMode) -> u32 {
        self.client.create_circle(
            &self.users[0],
            &self.token.address,
            &C,
            &n,
            &PERIOD,
            &GRACE,
            &mult,
            &mode,
        )
    }

    /// Crée un cercle, fait rejoindre `n` membres et le démarre.
    fn started(&self, n: u32, mult: u32) -> u32 {
        let cid = self.create(n, mult, OrderMode::Join);
        for u in &self.users[1..n as usize] {
            self.client.join(&cid, u);
        }
        self.client.start(&cid, &self.users[0]);
        cid
    }

    fn bal(&self, a: &Address) -> i128 {
        self.token.balance(a)
    }

    fn advance(&self, secs: u64) {
        let t = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(t + secs);
    }

    /// Invariant : solde du contrat = cautions + montants retirables + cotisations des tours en cours,
    /// sommés sur tous les cercles du contrat.
    fn check_invariant(&self, _cid: u32) {
        let mut due = 0;
        for cid in 0..self.client.circle_count() {
            let c = self.client.get_circle(&cid);
            for u in &self.users {
                if let Some(m) = self
                    .client
                    .try_get_member(&cid, u)
                    .ok()
                    .and_then(|r| r.ok())
                {
                    due += m.guarantee + m.claimable;
                    if c.status == Status::Active && m.active && m.paid_round == c.round + 1 {
                        due += C;
                    }
                }
            }
        }
        assert_eq!(self.bal(&self.id), due, "invariant de solde violé");
    }
}

/// N'autorise que `who` pour l'appel `fn_name` : tout autre `require_auth` échoue.
fn only_auth(
    t: &T,
    who: &Address,
    fn_name: &'static str,
    args: soroban_sdk::Vec<soroban_sdk::Val>,
) {
    t.env.mock_auths(&[MockAuth {
        address: who,
        invoke: &MockAuthInvoke {
            contract: &t.id,
            fn_name,
            args,
            sub_invokes: &[],
        },
    }]);
}

// ---------- Cas nominal ----------

#[test]
fn cycle_nominal_3_membres() {
    let t = setup(3);
    let cid = t.started(3, 1);
    t.check_invariant(cid);
    for round in 0..3u32 {
        let st = t.client.get_round_status(&cid);
        assert_eq!(st.round, round);
        assert_eq!(st.beneficiary, t.users[round as usize]);
        for u in &t.users {
            t.client.contribute(&cid, u);
            t.check_invariant(cid);
        }
        t.client.settle_round(&cid);
        t.check_invariant(cid);
    }
    assert_eq!(t.client.get_circle(&cid).status, Status::Completed);
    for u in &t.users {
        // cagnotte 300 + caution 100
        assert_eq!(t.client.claim(&cid, u), 3 * C + C);
        assert_eq!(t.client.get_member(&cid, u).defaults, 0);
        // a payé 300 de cotisations + 100 de caution, a reçu 400 : solde inchangé
        assert_eq!(t.bal(u), START_BAL);
    }
    assert_eq!(t.bal(&t.id), 0);
}

#[test]
fn evenements_emis() {
    let t = setup(3);
    let cid = t.started(3, 1);
    t.client.contribute(&cid, &t.users[1]);
    assert_eq!(
        t.env.events().all().filter_by_contract(&t.id),
        [Contributed {
            circle_id: cid,
            round: 0,
            member: t.users[1].clone(),
            amount: C
        }
        .to_xdr(&t.env, &t.id)]
    );
    t.client.contribute(&cid, &t.users[0]);
    t.client.contribute(&cid, &t.users[2]);
    t.client.settle_round(&cid);
    let ev = t.env.events().all().filter_by_contract(&t.id);
    assert_eq!(
        ev,
        [RoundSettled {
            circle_id: cid,
            round: 0,
            beneficiary: t.users[0].clone(),
            pot: 3 * C
        }
        .to_xdr(&t.env, &t.id)]
    );
}

#[test]
fn ordre_join_respecte_l_ordre_d_arrivee() {
    let t = setup(5);
    let cid = t.create(5, 1, OrderMode::Join);
    for u in &t.users[1..] {
        t.client.join(&cid, u);
    }
    t.client.start(&cid, &t.users[0]);
    let order = t.client.get_members(&cid);
    for (i, u) in t.users.iter().enumerate() {
        assert_eq!(order.get(i as u32).unwrap(), *u);
    }
}

#[test]
fn cercle_de_12_membres_complet() {
    let t = setup(12);
    let cid = t.started(12, 2);
    for _ in 0..12 {
        for u in &t.users {
            t.client.contribute(&cid, u);
        }
        t.client.settle_round(&cid);
        t.check_invariant(cid);
    }
    assert_eq!(t.client.get_circle(&cid).status, Status::Completed);
    for u in &t.users {
        t.client.claim(&cid, u);
        assert_eq!(t.bal(u), START_BAL);
    }
    assert_eq!(t.bal(&t.id), 0);
}

// ---------- Défauts et caution ----------

#[test]
fn defaut_couvert_par_la_caution() {
    let t = setup(3);
    let cid = t.started(3, 1);
    t.client.contribute(&cid, &t.users[0]);
    t.client.contribute(&cid, &t.users[1]);
    // users[2] ne paie pas ; trop tôt pour clôturer
    assert_eq!(
        t.client.try_settle_round(&cid),
        Err(Ok(Error::RoundNotOver))
    );
    t.advance(PERIOD + GRACE + 1);
    t.client.settle_round(&cid); // sans permission, appelé sans auth spécifique

    let m = t.client.get_member(&cid, &t.users[2]);
    assert_eq!(m.defaults, 1);
    assert_eq!(m.guarantee, 0);
    assert_eq!(t.client.get_circle(&cid).deficit, 0);
    // cagnotte complète pour le bénéficiaire 0
    assert_eq!(t.client.get_member(&cid, &t.users[0]).claimable, 3 * C);
    t.check_invariant(cid);
    assert_eq!(t.client.get_round_status(&cid).round, 1);
}

#[test]
fn caution_epuisee_cagnotte_reduite() {
    let t = setup(3);
    let cid = t.started(3, 1);
    // users[2] fait défaut aux tours 0 puis 1 : caution (1 cotisation) puis rien
    for round in 0..2 {
        t.client.contribute(&cid, &t.users[0]);
        t.client.contribute(&cid, &t.users[1]);
        t.advance(PERIOD + GRACE + 1);
        t.client.settle_round(&cid);
        // tour 0 : défaut couvert (cagnotte 300) ; tour 1 : caution épuisée (cagnotte 200)
        let expected = if round == 0 { 3 * C } else { 2 * C };
        assert_eq!(
            t.client.get_member(&cid, &t.users[round]).claimable,
            expected
        );
        t.check_invariant(cid);
    }
    let m = t.client.get_member(&cid, &t.users[2]);
    assert_eq!(m.defaults, 2);
    assert_eq!(t.client.get_circle(&cid).deficit, C);
}

#[test]
fn cloture_anticipee_quand_tous_ont_paye() {
    let t = setup(3);
    let cid = t.started(3, 1);
    for u in &t.users {
        t.client.contribute(&cid, u);
    }
    // aucun délai écoulé : autorisé car tous ont payé
    t.client.settle_round(&cid);
    assert_eq!(t.client.get_round_status(&cid).round, 1);
}

#[test]
fn defaut_au_dernier_tour_libere_les_cautions_restantes() {
    let t = setup(3);
    let cid = t.started(3, 2);
    for _ in 0..3 {
        t.client.contribute(&cid, &t.users[0]);
        t.client.contribute(&cid, &t.users[1]);
        t.advance(PERIOD + GRACE + 1);
        t.client.settle_round(&cid);
    }
    // users[2] : 3 défauts, caution de 200 consommée aux 2 premiers, 3e non couvert
    let m = t.client.get_member(&cid, &t.users[2]);
    assert_eq!(m.defaults, 3);
    assert_eq!(m.guarantee, 0);
    t.check_invariant(cid);
    // les bons payeurs reprennent leur caution
    assert!(t.client.get_member(&cid, &t.users[0]).claimable >= 2 * C);
    assert_eq!(t.client.get_member(&cid, &t.users[0]).guarantee, 0);
}

// ---------- Abus et erreurs ----------

#[test]
fn double_paiement_refuse() {
    let t = setup(3);
    let cid = t.started(3, 1);
    t.client.contribute(&cid, &t.users[0]);
    assert_eq!(
        t.client.try_contribute(&cid, &t.users[0]),
        Err(Ok(Error::AlreadyPaid))
    );
    assert_eq!(t.bal(&t.users[0]), START_BAL - 2 * C); // caution + cotisation
}

#[test]
fn paiement_hors_fenetre_ou_hors_etat_refuse() {
    let t = setup(3);
    let cid = t.create(3, 1, OrderMode::Join);
    t.client.join(&cid, &t.users[1]);
    // cercle encore ouvert
    assert_eq!(
        t.client.try_contribute(&cid, &t.users[0]),
        Err(Ok(Error::NotActive))
    );
    assert_eq!(t.client.try_settle_round(&cid), Err(Ok(Error::NotActive)));
    t.client.join(&cid, &t.users[2]);
    t.client.start(&cid, &t.users[0]);
    t.advance(PERIOD + GRACE); // dernière seconde de grâce : encore accepté
    t.client.contribute(&cid, &t.users[0]);
    t.advance(1);
    assert_eq!(
        t.client.try_contribute(&cid, &t.users[1]),
        Err(Ok(Error::PaymentWindowClosed))
    );
}

#[test]
fn non_membre_rejete() {
    let t = setup(4);
    let cid = t.started(3, 1);
    let intrus = &t.users[3];
    assert_eq!(
        t.client.try_contribute(&cid, intrus),
        Err(Ok(Error::NotMember))
    );
    assert_eq!(t.client.try_claim(&cid, intrus), Err(Ok(Error::NotMember)));
    assert_eq!(
        t.client.try_get_member(&cid, intrus),
        Err(Ok(Error::NotMember))
    );
    assert_eq!(t.client.try_join(&cid, intrus), Err(Ok(Error::NotOpen)));
}

#[test]
fn double_claim_refuse() {
    let t = setup(3);
    let cid = t.started(3, 1);
    for u in &t.users {
        t.client.contribute(&cid, u);
    }
    t.client.settle_round(&cid);
    assert_eq!(t.client.claim(&cid, &t.users[0]), 3 * C);
    assert_eq!(
        t.client.try_claim(&cid, &t.users[0]),
        Err(Ok(Error::NothingToClaim))
    );
    // un membre sans rien à retirer
    assert_eq!(
        t.client.try_claim(&cid, &t.users[1]),
        Err(Ok(Error::NothingToClaim))
    );
    t.check_invariant(cid);
}

#[test]
fn bornes_de_membres_et_parametres() {
    let t = setup(12);
    let c = &t.client;
    let tk = &t.token.address;
    let u = &t.users[0];
    let mk = |contrib: i128, n: u32, period: u64, grace: u64, mult: u32| {
        c.try_create_circle(
            u,
            tk,
            &contrib,
            &n,
            &period,
            &grace,
            &mult,
            &OrderMode::Join,
        )
    };
    let (p, g) = (MIN_PERIOD, MIN_GRACE);
    // membres 3..=12
    assert_eq!(mk(C, 2, p, g, 1), Err(Ok(Error::InvalidMembers)));
    assert_eq!(mk(C, 13, p, g, 1), Err(Ok(Error::InvalidMembers)));
    assert_eq!(mk(C, 0, p, g, 1), Err(Ok(Error::InvalidMembers)));
    assert!(mk(C, 3, p, g, 1).is_ok());
    assert!(mk(C, 12, p, g, 11).is_ok());
    // caution : 1 <= mult <= n - 1
    assert_eq!(mk(C, 12, p, g, 12), Err(Ok(Error::InvalidGuarantee)));
    assert_eq!(mk(C, 3, p, g, 3), Err(Ok(Error::InvalidGuarantee)));
    assert_eq!(mk(C, 3, p, g, 0), Err(Ok(Error::GuaranteeTooLow)));
    assert_eq!(mk(C, 12, p, g, 0), Err(Ok(Error::GuaranteeTooLow)));
    // montants
    assert_eq!(mk(0, 3, p, g, 1), Err(Ok(Error::InvalidAmount)));
    assert_eq!(mk(-5, 3, p, g, 1), Err(Ok(Error::InvalidAmount)));
    assert_eq!(
        mk(i128::MAX, 3, p, g, 1),
        Err(Ok(Error::ContributionTooLarge))
    );
    assert_eq!(
        mk(MAX_CONTRIBUTION + 1, 3, p, g, 1),
        Err(Ok(Error::ContributionTooLarge))
    );
    // durées
    assert_eq!(mk(C, 3, 0, g, 1), Err(Ok(Error::InvalidPeriod)));
    assert_eq!(mk(C, 3, 1, 0, 1), Err(Ok(Error::InvalidPeriod)));
    assert_eq!(mk(C, 3, p - 1, g, 1), Err(Ok(Error::InvalidPeriod)));
    assert_eq!(mk(C, 3, p, g - 1, 1), Err(Ok(Error::InvalidPeriod)));
    assert_eq!(mk(C, 3, p, 0, 1), Err(Ok(Error::InvalidPeriod)));
    assert_eq!(
        mk(C, 3, MAX_DURATION + 1, g, 1),
        Err(Ok(Error::InvalidPeriod))
    );
    assert_eq!(
        mk(C, 3, p, MAX_DURATION + 1, 1),
        Err(Ok(Error::InvalidPeriod))
    );
    assert!(mk(C, 3, MAX_DURATION, MAX_DURATION, 1).is_ok());
    // un cercle rejeté n'a consommé aucun identifiant : seuls 3 cercles valides existent
    assert_eq!(c.circle_count(), 3);
}

#[test]
fn cotisation_maximale_acceptee_et_cycle_sans_depassement() {
    // Plafond : le cumul n² × cotisation reste très loin des bornes de i128.
    assert!(MAX_CONTRIBUTION
        .checked_mul((MAX_MEMBERS * MAX_MEMBERS) as i128 * 2)
        .is_some());
    let t = setup(3);
    let mint = StellarAssetClient::new(&t.env, &t.token.address);
    for u in &t.users {
        mint.mint(u, &(4 * MAX_CONTRIBUTION));
    }
    let cid = t.client.create_circle(
        &t.users[0],
        &t.token.address,
        &MAX_CONTRIBUTION,
        &3,
        &PERIOD,
        &GRACE,
        &2,
        &OrderMode::Join,
    );
    t.client.join(&cid, &t.users[1]);
    t.client.join(&cid, &t.users[2]);
    t.client.start(&cid, &t.users[0]);
    for _ in 0..3 {
        t.advance(PERIOD + GRACE + 1); // tout le monde fait défaut : caution puis déficit
        t.client.settle_round(&cid);
    }
    assert_eq!(t.client.get_circle(&cid).status, Status::Completed);
}

#[test]
fn adhesion_cercle_plein_doublon_et_demarrage() {
    let t = setup(5);
    let cid = t.create(3, 1, OrderMode::Join);
    assert_eq!(
        t.client.try_join(&cid, &t.users[0]),
        Err(Ok(Error::AlreadyMember))
    );
    assert_eq!(
        t.client.try_start(&cid, &t.users[0]),
        Err(Ok(Error::CircleNotFull))
    );
    t.client.join(&cid, &t.users[1]);
    t.client.join(&cid, &t.users[2]);
    assert_eq!(
        t.client.try_join(&cid, &t.users[3]),
        Err(Ok(Error::CircleFull))
    );
    assert_eq!(
        t.client.try_start(&cid, &t.users[3]),
        Err(Ok(Error::NotMember))
    );
    t.client.start(&cid, &t.users[1]);
    assert_eq!(
        t.client.try_start(&cid, &t.users[1]),
        Err(Ok(Error::NotOpen))
    );
    // caution déposée à l'adhésion
    assert_eq!(t.bal(&t.id), 3 * C);
    assert_eq!(t.client.try_get_circle(&99), Err(Ok(Error::CircleNotFound)));
}

#[test]
fn quitter_et_annuler_remboursent_les_cautions() {
    let t = setup(3);
    let cid = t.create(3, 2, OrderMode::Join);
    t.client.join(&cid, &t.users[1]);
    assert_eq!(
        t.client.try_leave(&cid, &t.users[0]),
        Err(Ok(Error::CreatorCannotLeave))
    );
    t.client.leave(&cid, &t.users[1]);
    assert_eq!(t.client.get_members(&cid).len(), 1);
    assert_eq!(t.client.claim(&cid, &t.users[1]), 2 * C);
    assert_eq!(t.bal(&t.users[1]), START_BAL);
    // peut rejoindre à nouveau
    t.client.join(&cid, &t.users[1]);
    t.client.join(&cid, &t.users[2]);
    t.check_invariant(cid);
    // annulation
    let cid2 = t.create(3, 1, OrderMode::Join);
    t.client.join(&cid2, &t.users[1]);
    t.client.cancel(&cid2);
    assert_eq!(t.client.get_circle(&cid2).status, Status::Cancelled);
    assert_eq!(
        t.client.try_join(&cid2, &t.users[2]),
        Err(Ok(Error::NotOpen))
    );
    assert_eq!(t.client.try_cancel(&cid2), Err(Ok(Error::NotOpen)));
    t.client.claim(&cid2, &t.users[0]);
    t.client.claim(&cid2, &t.users[1]);
    assert_eq!(
        t.client.try_leave(&cid2, &t.users[1]),
        Err(Ok(Error::NotOpen))
    );
    t.check_invariant(cid2);
}

#[test]
fn leave_refuse_apres_demarrage() {
    let t = setup(3);
    let cid = t.started(3, 1);
    assert_eq!(
        t.client.try_leave(&cid, &t.users[1]),
        Err(Ok(Error::NotOpen))
    );
    assert_eq!(t.client.try_cancel(&cid), Err(Ok(Error::NotOpen)));
}

// ---------- Autorisations ----------

#[test]
#[should_panic(expected = "Auth")]
fn contribute_sans_autorisation_du_membre() {
    let t = setup(3);
    let cid = t.started(3, 1);
    let attacker = Address::generate(&t.env);
    only_auth(
        &t,
        &attacker,
        "contribute",
        (cid, t.users[1].clone()).into_val(&t.env),
    );
    t.client.contribute(&cid, &t.users[1]);
}

#[test]
#[should_panic(expected = "Auth")]
fn claim_sans_autorisation_du_membre() {
    let t = setup(3);
    let cid = t.started(3, 1);
    for u in &t.users {
        t.client.contribute(&cid, u);
    }
    t.client.settle_round(&cid);
    let attacker = Address::generate(&t.env);
    only_auth(
        &t,
        &attacker,
        "claim",
        (cid, t.users[0].clone()).into_val(&t.env),
    );
    t.client.claim(&cid, &t.users[0]);
}

#[test]
#[should_panic(expected = "Auth")]
fn join_sans_autorisation() {
    let t = setup(3);
    let cid = t.create(3, 1, OrderMode::Join);
    let attacker = Address::generate(&t.env);
    only_auth(
        &t,
        &attacker,
        "join",
        (cid, t.users[1].clone()).into_val(&t.env),
    );
    t.client.join(&cid, &t.users[1]);
}

#[test]
#[should_panic(expected = "Auth")]
fn create_circle_sans_autorisation_du_createur() {
    let t = setup(3);
    let attacker = Address::generate(&t.env);
    only_auth(
        &t,
        &attacker,
        "create_circle",
        (
            t.users[0].clone(),
            t.token.address.clone(),
            C,
            3u32,
            PERIOD,
            GRACE,
            1u32,
            OrderMode::Join,
        )
            .into_val(&t.env),
    );
    t.create(3, 1, OrderMode::Join);
}

#[test]
#[should_panic(expected = "Auth")]
fn cancel_par_un_non_createur() {
    let t = setup(3);
    let cid = t.create(3, 1, OrderMode::Join);
    only_auth(&t, &t.users[1], "cancel", (cid,).into_val(&t.env));
    t.client.cancel(&cid);
}

#[test]
#[should_panic(expected = "Auth")]
fn leave_sans_autorisation() {
    let t = setup(3);
    let cid = t.create(3, 1, OrderMode::Join);
    t.client.join(&cid, &t.users[1]);
    only_auth(
        &t,
        &t.users[2],
        "leave",
        (cid, t.users[1].clone()).into_val(&t.env),
    );
    t.client.leave(&cid, &t.users[1]);
}

#[test]
#[should_panic(expected = "Auth")]
fn start_sans_autorisation() {
    let t = setup(3);
    let cid = t.create(3, 1, OrderMode::Join);
    t.client.join(&cid, &t.users[1]);
    t.client.join(&cid, &t.users[2]);
    only_auth(
        &t,
        &t.users[2],
        "start",
        (cid, t.users[0].clone()).into_val(&t.env),
    );
    t.client.start(&cid, &t.users[0]);
}

// ---------- TTL ----------

#[test]
fn ttl_prolonge_et_extend_ttl_sans_permission() {
    let t = setup(3);
    let cid = t.create(3, 1, OrderMode::Join);
    let key = DataKey::Circle(cid);
    let ttl = |t: &T| {
        t.env
            .as_contract(&t.id, || t.env.storage().persistent().get_ttl(&key))
    };
    let initial = ttl(&t);
    assert!(
        initial >= 30 * 17_280,
        "TTL initial insuffisant : {initial}"
    );
    // 60 jours plus tard (au-dessous du TTL initial), l'entrée vit encore mais son TTL est bas
    let seq = t.env.ledger().sequence();
    t.env.ledger().set_sequence_number(seq + 160 * 17_280);
    assert!(ttl(&t) < 30 * 17_280);
    t.client.extend_ttl(&cid);
    assert!(ttl(&t) >= 30 * 17_280);
    // le cercle reste lisible
    assert_eq!(t.client.get_circle(&cid).status, Status::Open);
}

#[test]
fn ecriture_prolonge_le_ttl() {
    let t = setup(3);
    let cid = t.create(3, 1, OrderMode::Join);
    let seq = t.env.ledger().sequence();
    t.env.ledger().set_sequence_number(seq + 160 * 17_280);
    t.client.join(&cid, &t.users[1]);
    let key = DataKey::Members(cid);
    let ttl = t
        .env
        .as_contract(&t.id, || t.env.storage().persistent().get_ttl(&key));
    assert!(ttl >= 30 * 17_280);
}

// ---------- Budget de ressources ----------

#[test]
fn budget_settle_round_a_12_membres_pire_cas() {
    let t = setup(12);
    let cid = t.started(12, 11);
    // pire cas : personne n'a payé, 12 défauts couverts, écritures de 12 membres + cercle
    t.advance(PERIOD + GRACE + 1);
    t.client.settle_round(&cid);
    let b = t.env.cost_estimate().budget();
    let (cpu, mem) = (b.cpu_instruction_cost(), b.memory_bytes_cost());
    std::println!("settle_round (12 membres, 12 défauts) : cpu={cpu} mem={mem}");
    // Limites réseau par transaction : 400 M d'instructions, 41 Mo de mémoire.
    assert!(cpu < 100_000_000, "cpu={cpu}");
    assert!(mem < 20_000_000, "mem={mem}");
}

#[test]
fn contribute_et_claim_prolongent_le_ttl_du_cercle() {
    let t = setup(3);
    let cid = t.started(3, 1);
    let ttl = |key: &DataKey| {
        t.env
            .as_contract(&t.id, || t.env.storage().persistent().get_ttl(key))
    };
    let seq = t.env.ledger().sequence();
    t.env.ledger().set_sequence_number(seq + 160 * 17_280);
    assert!(ttl(&DataKey::Circle(cid)) < 30 * 17_280);
    t.client.contribute(&cid, &t.users[0]);
    assert!(ttl(&DataKey::Circle(cid)) >= 30 * 17_280);
    assert!(ttl(&DataKey::Members(cid)) >= 30 * 17_280);
}
