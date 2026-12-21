//! Tests adversariaux (Shérif QA). Chaque test tente d'exploiter une faille
//! soupçonnée ; voir docs/QA-contrat.md pour les scénarios et les constats.
//!
//! Les tests marqués `#[ignore = "bug: ..."]` décrivent le comportement attendu
//! après correction : ils échouent volontairement tant que le contrat n'est pas corrigé
//! (`cargo test -- --ignored` pour les lancer).
#![cfg(test)]
extern crate std;

use crate::storage::DataKey;
use crate::{Error, OrderMode, Status, Tontine, TontineClient};
use soroban_sdk::testutils::cost_estimate::{
    InvocationResourceLimits, NetworkInvocationResourceLimits,
};
use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};
use soroban_sdk::testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke};
use soroban_sdk::{
    contract, contractimpl, contracttype,
    token::{StellarAssetClient, TokenClient},
    Address, Env, IntoVal, MuxedAddress,
};
use std::vec::Vec as StdVec;

const C: i128 = 100;
const PERIOD: u64 = 1_000;
const GRACE: u64 = 200;
const BAL: i128 = 100_000;
const DAY: u32 = 17_280;
/// Un seul point d'adaptation si la signature de `create_circle` évolue.
const JOIN: OrderMode = OrderMode::Join;

// ---------- Jeton malveillant de test ----------

#[contracttype]
enum K {
    Bal(Address),
    Deny,
    Target,
    Cid,
    Victim,
    Outcome,
}

/// Jeton SEP-41 minimal et hostile : peut refuser un destinataire, ou tenter de
/// rappeler le contrat de tontine (`claim`) pendant un transfert (réentrance).
#[contract]
pub struct EvilToken;

#[contractimpl]
impl EvilToken {
    pub fn mint(env: Env, to: Address, amount: i128) {
        let b = Self::balance(env.clone(), to.clone());
        env.storage().persistent().set(&K::Bal(to), &(b + amount));
    }
    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&K::Bal(id)).unwrap_or(0)
    }
    pub fn deny(env: Env, who: Address) {
        env.storage().instance().set(&K::Deny, &who);
    }
    pub fn allow_all(env: Env) {
        env.storage().instance().remove(&K::Deny);
    }
    pub fn reenter(env: Env, target: Address, circle_id: u32, victim: Address) {
        env.storage().instance().set(&K::Target, &target);
        env.storage().instance().set(&K::Cid, &circle_id);
        env.storage().instance().set(&K::Victim, &victim);
    }
    /// 0 = rappel réussi, 1 = rappel exécuté (erreur de contrat), 2 = rappel refusé par l'hôte, 99 = pas tenté.
    pub fn outcome(env: Env) -> u32 {
        env.storage().instance().get(&K::Outcome).unwrap_or(99)
    }
    pub fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        let to = to.address();
        if let Some(target) = env.storage().instance().get::<K, Address>(&K::Target) {
            let cid: u32 = env.storage().instance().get(&K::Cid).unwrap();
            let victim: Address = env.storage().instance().get(&K::Victim).unwrap();
            let code: u32 = match TontineClient::new(&env, &target).try_claim(&cid, &victim) {
                Ok(_) => 0,
                Err(Ok(_)) => 1,
                Err(Err(_)) => 2,
            };
            env.storage().instance().set(&K::Outcome, &code);
        }
        if env.storage().instance().get::<K, Address>(&K::Deny) == Some(to.clone()) {
            panic!("destinataire refuse");
        }
        let fb = Self::balance(env.clone(), from.clone());
        assert!(fb >= amount, "solde insuffisant");
        env.storage()
            .persistent()
            .set(&K::Bal(from), &(fb - amount));
        let tb = Self::balance(env.clone(), to.clone());
        env.storage().persistent().set(&K::Bal(to), &(tb + amount));
    }
}

// ---------- Monde de test (jeton d'actif Stellar réel) ----------

struct W<'a> {
    env: Env,
    id: Address,
    client: TontineClient<'a>,
    token: TokenClient<'a>,
    users: StdVec<Address>,
}

fn world<'a>(n: usize) -> W<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let token = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let mut users = StdVec::new();
    for _ in 0..n {
        let u = Address::generate(&env);
        mint.mint(&u, &BAL);
        users.push(u);
    }
    W {
        env,
        id,
        client,
        token,
        users,
    }
}

impl W<'_> {
    fn create_with(&self, tok: &Address, n: u32, mult: u32, period: u64, grace: u64) -> u32 {
        self.client
            .create_circle(&self.users[0], tok, &C, &n, &period, &grace, &mult, &JOIN)
    }
    fn create(&self, n: u32, mult: u32) -> u32 {
        self.create_with(&self.token.address, n, mult, PERIOD, GRACE)
    }
    fn started(&self, n: u32, mult: u32) -> u32 {
        let cid = self.create(n, mult);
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
    fn advance_ledgers(&self, n: u32) {
        let s = self.env.ledger().sequence();
        self.env.ledger().set_sequence_number(s + n);
    }
    /// Somme des montants dus par le contrat sur tous les cercles.
    fn due(&self) -> i128 {
        let mut due = 0;
        for cid in 0..self.client.circle_count() {
            let c = self.client.get_circle(&cid);
            for u in &self.users {
                if let Ok(Ok(m)) = self.client.try_get_member(&cid, u) {
                    due += m.guarantee + m.claimable;
                    if c.status == Status::Active && m.active && m.paid_round == c.round + 1 {
                        due += c.contribution;
                    }
                }
            }
        }
        due
    }
    fn check(&self) {
        assert_eq!(
            self.bal(&self.id),
            self.due(),
            "conservation des fonds violée"
        );
        let total: i128 = self.users.iter().map(|u| self.bal(u)).sum::<i128>() + self.bal(&self.id);
        assert_eq!(
            total,
            self.users.len() as i128 * BAL,
            "création/destruction de jetons"
        );
    }
    fn pay_all(&self, cid: u32) {
        for u in &self.users {
            let _ = self.client.try_contribute(&cid, u);
        }
    }
}

// ---------- Propriété : conservation des fonds sur scénarios pseudo-aléatoires ----------

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }
}

fn scenario(seed: u64) {
    let mut rng = Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1);
    let n = 3 + rng.below(10) as u32;
    let mult = rng.below(n as u64) as u32;
    let w = world(n as usize + 1); // le dernier utilisateur est un intrus qui entre et sort
    let cid = w.create(n, mult);
    for u in &w.users[1..n as usize] {
        w.client.join(&cid, u);
    }
    w.check();
    // churn avant démarrage : départs, retraits partiels, retours, intrus
    for _ in 0..rng.below(6) {
        let i = 1 + rng.below(n as u64 - 1) as usize;
        let u = &w.users[i];
        w.client.leave(&cid, u);
        w.check();
        w.client.join(&cid, &w.users[n as usize]); // l'intrus prend la place
        w.check();
        w.client.leave(&cid, &w.users[n as usize]);
        if rng.below(2) == 0 {
            let _ = w.client.try_claim(&cid, u);
        }
        w.client.join(&cid, u);
        w.check();
    }
    w.client.start(&cid, &w.users[0]);
    w.check();

    let mut expected_defaults = std::vec![0u32; n as usize];
    let mut beneficiaries = StdVec::new();
    for _round in 0..n {
        let st = w.client.get_round_status(&cid);
        assert!(
            !beneficiaries.contains(&st.beneficiary),
            "bénéficiaire servi deux fois"
        );
        beneficiaries.push(st.beneficiary.clone());
        let mut all_paid = true;
        for i in 0..n as usize {
            let u = &w.users[i];
            if rng.below(10) < 7 {
                w.client.contribute(&cid, u);
                assert_eq!(
                    w.client.try_contribute(&cid, u),
                    Err(Ok(Error::AlreadyPaid)),
                    "double paiement"
                );
            } else {
                all_paid = false;
                expected_defaults[i] += 1;
            }
            if rng.below(10) < 3 {
                let _ = w
                    .client
                    .try_claim(&cid, &w.users[rng.below(n as u64) as usize]);
            }
            w.check();
        }
        if !all_paid {
            assert_eq!(
                w.client.try_settle_round(&cid),
                Err(Ok(Error::RoundNotOver))
            );
            w.advance(PERIOD + GRACE + 1);
        }
        w.client.settle_round(&cid);
        w.check();
    }
    assert_eq!(w.client.get_circle(&cid).status, Status::Completed);
    for i in 0..n as usize {
        assert_eq!(
            w.client.get_member(&cid, &w.users[i]).defaults,
            expected_defaults[i],
            "compteur de défauts"
        );
    }
    for u in &w.users {
        let _ = w.client.try_claim(&cid, u);
        assert!(w.client.try_claim(&cid, u).is_err(), "double claim");
    }
    w.check();
    assert_eq!(w.bal(&w.id), 0, "des fonds restent bloqués dans le contrat");
}

#[test]
fn conservation_des_fonds_scenarios_aleatoires() {
    for seed in 1..=10 {
        scenario(seed);
    }
}

// ---------- Réentrance et jetons hostiles ----------

struct E<'a> {
    id: Address,
    client: TontineClient<'a>,
    tok: EvilTokenClient<'a>,
    users: StdVec<Address>,
}

fn evil_world<'a>(n: usize) -> E<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let tid = env.register(EvilToken, ());
    let tok = EvilTokenClient::new(&env, &tid);
    let mut users = StdVec::new();
    for _ in 0..n {
        let u = Address::generate(&env);
        tok.mint(&u, &BAL);
        users.push(u);
    }
    E {
        id,
        client,
        tok,
        users,
    }
}

impl E<'_> {
    fn started(&self, n: u32, mult: u32) -> u32 {
        let cid = self.client.create_circle(
            &self.users[0],
            &self.tok.address,
            &C,
            &n,
            &PERIOD,
            &GRACE,
            &mult,
            &JOIN,
        );
        for u in &self.users[1..n as usize] {
            self.client.join(&cid, u);
        }
        self.client.start(&cid, &self.users[0]);
        cid
    }
}

#[test]
fn reentrance_pendant_claim_et_contribute_refusee() {
    let e = evil_world(3);
    let cid = e.started(3, 1);
    for u in &e.users {
        e.client.contribute(&cid, u);
    }
    e.client.settle_round(&cid);
    let before = e.client.get_member(&cid, &e.users[0]).claimable; // 3C + (rien) = cagnotte
    assert_eq!(before, 3 * C);
    // 1) pendant `contribute` d'un autre membre, le jeton tente de vider le bénéficiaire via claim
    e.tok.reenter(&e.id, &cid, &e.users[0]);
    let r = e.client.try_contribute(&cid, &e.users[1]);
    let outcome = e.tok.outcome();
    assert_ne!(
        outcome, 0,
        "RÉENTRANCE : un claim imbriqué a réussi pendant contribute"
    );
    assert_ne!(
        outcome, 1,
        "RÉENTRANCE : le contrat a exécuté un appel imbriqué"
    );
    if r.is_ok() {
        assert_eq!(outcome, 2, "l'hôte doit refuser le rappel");
    }
    // la cagnotte du bénéficiaire n'a pas bougé et reste retirable une seule fois
    assert_eq!(e.client.get_member(&cid, &e.users[0]).claimable, before);
    // 2) pendant `claim` lui-même
    e.tok.reenter(&e.id, &cid, &e.users[0]);
    let got = e.client.try_claim(&cid, &e.users[0]);
    assert_ne!(e.tok.outcome(), 0);
    assert_ne!(e.tok.outcome(), 1);
    if got.is_ok() {
        assert_eq!(e.tok.balance(&e.users[0]), BAL - C - C + before); // payé 2 cotisations (r0) + caution
    }
    let paid_out = e.tok.balance(&e.users[0]) - (BAL - 2 * C);
    assert!(
        paid_out == 0 || paid_out == before,
        "retrait partiel ou doublé : {paid_out}"
    );
}

#[test]
fn destinataire_refuse_ne_bloque_que_lui() {
    let e = evil_world(3);
    let cid = e.started(3, 0);
    // users[0] (bénéficiaire du tour 0) ne peut pas recevoir : ex. trustline absente / compte gelé
    e.tok.deny(&e.users[0]);
    for _ in 0..3 {
        for u in &e.users {
            e.client.contribute(&cid, u);
        }
        e.client.settle_round(&cid); // le règlement ne touche jamais au jeton
    }
    assert_eq!(e.client.get_circle(&cid).status, Status::Completed);
    // les autres retirent normalement
    assert_eq!(e.client.claim(&cid, &e.users[1]), 3 * C);
    assert_eq!(e.client.claim(&cid, &e.users[2]), 3 * C);
    // le membre bloqué échoue sans perdre sa créance
    assert!(e.client.try_claim(&cid, &e.users[0]).is_err());
    assert_eq!(e.client.get_member(&cid, &e.users[0]).claimable, 3 * C);
    // dès que le blocage est levé (trustline ajoutée), il est payé
    e.tok.allow_all();
    assert_eq!(e.client.claim(&cid, &e.users[0]), 3 * C);
    assert_eq!(e.tok.balance(&e.id), 0);
}

#[test]
fn jeton_non_contrat_cree_un_cercle_mort_sans_perte() {
    // Caractérisation (constat M-3) : une adresse quelconque est acceptée comme jeton.
    let w = world(3);
    let fake = Address::generate(&w.env);
    let cid = w.create_with(&fake, 3, 0, PERIOD, GRACE);
    w.client.join(&cid, &w.users[1]);
    w.client.join(&cid, &w.users[2]);
    w.client.start(&cid, &w.users[0]);
    assert!(w.client.try_contribute(&cid, &w.users[0]).is_err());
    // personne ne peut payer : rien n'est perdu, le cercle se règle en défauts
    w.advance(PERIOD + GRACE + 1);
    w.client.settle_round(&cid);
    assert_eq!(w.client.get_member(&cid, &w.users[1]).defaults, 1);
}

// ---------- Autorisations réelles (arbre d'autorisation complet) ----------

#[test]
fn autorisations_reelles_join_contribute_claim() {
    let w = world(3);
    let cid = w.create(3, 1);
    let tok = &w.token.address;
    let u1 = &w.users[1];
    // join : le membre signe join + le transfert de sa caution, rien d'autre
    w.env.mock_auths(&[MockAuth {
        address: u1,
        invoke: &MockAuthInvoke {
            contract: &w.id,
            fn_name: "join",
            args: (cid, u1.clone()).into_val(&w.env),
            sub_invokes: &[MockAuthInvoke {
                contract: tok,
                fn_name: "transfer",
                args: (u1.clone(), w.id.clone(), C).into_val(&w.env),
                sub_invokes: &[],
            }],
        },
    }]);
    w.client.join(&cid, u1);
    w.env.mock_all_auths();
    w.client.join(&cid, &w.users[2]);
    w.client.start(&cid, &w.users[0]);
    // contribute sans la signature du transfert : refusé
    w.env.mock_auths(&[MockAuth {
        address: u1,
        invoke: &MockAuthInvoke {
            contract: &w.id,
            fn_name: "contribute",
            args: (cid, u1.clone()).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.client.try_contribute(&cid, u1).is_err());
    // avec le sous-appel exact : accepté
    w.env.mock_auths(&[MockAuth {
        address: u1,
        invoke: &MockAuthInvoke {
            contract: &w.id,
            fn_name: "contribute",
            args: (cid, u1.clone()).into_val(&w.env),
            sub_invokes: &[MockAuthInvoke {
                contract: tok,
                fn_name: "transfer",
                args: (u1.clone(), w.id.clone(), C).into_val(&w.env),
                sub_invokes: &[],
            }],
        },
    }]);
    w.client.contribute(&cid, u1);
    // avec un montant détourné (1 au lieu de C) : refusé
    let u2 = &w.users[2];
    w.env.mock_auths(&[MockAuth {
        address: u2,
        invoke: &MockAuthInvoke {
            contract: &w.id,
            fn_name: "contribute",
            args: (cid, u2.clone()).into_val(&w.env),
            sub_invokes: &[MockAuthInvoke {
                contract: tok,
                fn_name: "transfer",
                args: (u2.clone(), w.id.clone(), 1i128).into_val(&w.env),
                sub_invokes: &[],
            }],
        },
    }]);
    assert!(w.client.try_contribute(&cid, u2).is_err());
    // claim : la seule signature du membre suffit (le contrat est l'émetteur du transfert)
    w.env.mock_all_auths();
    w.pay_all(cid);
    w.client.settle_round(&cid);
    let u0 = &w.users[0];
    w.env.mock_auths(&[MockAuth {
        address: u0,
        invoke: &MockAuthInvoke {
            contract: &w.id,
            fn_name: "claim",
            args: (cid, u0.clone()).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert_eq!(w.client.claim(&cid, u0), 3 * C);
}

#[test]
fn settle_round_et_extend_ttl_sans_aucune_autorisation() {
    let w = world(3);
    let cid = w.started(3, 0);
    w.pay_all(cid);
    w.env.mock_auths(&[]); // personne n'a signé
    w.client.settle_round(&cid); // un tiers peut régler : pas de blocage si un acteur disparaît
    w.client.extend_ttl(&cid);
    // mais contribute / claim exigent bien la signature
    assert!(w.client.try_contribute(&cid, &w.users[0]).is_err());
    assert!(w.client.try_claim(&cid, &w.users[0]).is_err());
}

// ---------- Griefing ----------

#[test]
fn membre_qui_ne_paie_jamais_ne_bloque_pas_le_cercle() {
    let w = world(4);
    let cid = w.started(4, 1);
    for _ in 0..4 {
        for u in &w.users[..3] {
            w.client.contribute(&cid, u);
        }
        assert_eq!(
            w.client.try_settle_round(&cid),
            Err(Ok(Error::RoundNotOver))
        );
        w.advance(PERIOD + GRACE + 1);
        w.env.mock_auths(&[]);
        w.client.settle_round(&cid); // tiers sans autorisation
        w.env.mock_all_auths();
        w.check();
    }
    assert_eq!(w.client.get_circle(&cid).status, Status::Completed);
    assert_eq!(w.client.get_member(&cid, &w.users[3]).defaults, 4);
    for u in &w.users {
        let _ = w.client.try_claim(&cid, u);
    }
    w.check();
    assert_eq!(w.bal(&w.id), 0);
}

#[test]
fn createur_ne_peut_ni_annuler_ni_quitter_apres_demarrage_ou_paiement() {
    let w = world(3);
    let cid = w.started(3, 1);
    w.client.contribute(&cid, &w.users[1]);
    assert_eq!(w.client.try_cancel(&cid), Err(Ok(Error::NotOpen)));
    assert_eq!(
        w.client.try_leave(&cid, &w.users[0]),
        Err(Ok(Error::NotOpen))
    );
    assert_eq!(
        w.client.try_leave(&cid, &w.users[1]),
        Err(Ok(Error::NotOpen))
    );
    w.check();
}

#[test]
fn double_reglement_et_bornes_de_temps() {
    let w = world(3);
    let cid = w.started(3, 0);
    w.pay_all(cid);
    w.client.settle_round(&cid);
    // même tour réglé deux fois : impossible, aucune cagnotte doublée
    assert_eq!(
        w.client.try_settle_round(&cid),
        Err(Ok(Error::RoundNotOver))
    );
    assert_eq!(w.client.get_member(&cid, &w.users[0]).claimable, 3 * C);
    w.check();
    // borne exacte : à `échéance + grâce` inclus on ne peut pas régler, à +1 oui
    w.client.contribute(&cid, &w.users[0]);
    w.advance(PERIOD + GRACE);
    assert_eq!(
        w.client.try_settle_round(&cid),
        Err(Ok(Error::RoundNotOver))
    );
    w.client.contribute(&cid, &w.users[1]); // encore accepté à la dernière seconde
    w.advance(1);
    assert_eq!(
        w.client.try_contribute(&cid, &w.users[2]),
        Err(Ok(Error::PaymentWindowClosed))
    );
    w.client.settle_round(&cid);
    w.check();
    // après la fin : plus rien à régler
    w.advance(PERIOD + GRACE + 1);
    w.client.settle_round(&cid);
    assert_eq!(w.client.try_settle_round(&cid), Err(Ok(Error::NotActive)));
    w.check();
}

// ---------- Économie : limites connues, prouvées ----------

#[test]
fn inconnu_entre_en_2e_position_sans_caution_et_part_avec_la_cagnotte() {
    // Constat I-1 : cercle public sans liste d'invités + caution 0 = « join and run ».
    let w = world(4);
    let cid = w.create(4, 0);
    let attacker = &w.users[1];
    w.client.join(&cid, attacker); // entré juste après le créateur : servi au tour 1
    w.client.join(&cid, &w.users[2]);
    w.client.join(&cid, &w.users[3]);
    w.client.start(&cid, &w.users[0]);
    for round in 0..4 {
        for (i, u) in w.users.iter().enumerate() {
            if i == 1 && round >= 2 {
                continue; // l'attaquant ne paie plus une fois servi
            }
            w.client.contribute(&cid, u);
        }
        if round >= 2 {
            w.advance(PERIOD + GRACE + 1);
        }
        w.client.settle_round(&cid);
    }
    for u in &w.users {
        let _ = w.client.try_claim(&cid, u);
    }
    w.check();
    let net = |i: usize| w.bal(&w.users[i]) - BAL;
    assert!(net(1) > 0, "l'attaquant gagne");
    assert!(net(2) < 0 && net(3) < 0, "des membres honnêtes perdent");
    assert_eq!(net(0) + net(1) + net(2) + net(3), 0);
}

#[test]
fn periode_d_une_seconde_piege_les_membres_et_enrichit_le_createur() {
    // Constat I-2 : period=1 s, grace=0 accepté ; le créateur paie dans la même seconde que `start`
    // (appel groupé via son propre contrat), les autres n'ont aucune chance (fermeture de ledger ≈ 5 s).
    let w = world(3);
    let cid = w.create_with(&w.token.address, 3, 2, 1, 0);
    w.client.join(&cid, &w.users[1]);
    w.client.join(&cid, &w.users[2]);
    w.client.start(&cid, &w.users[0]);
    w.client.contribute(&cid, &w.users[0]);
    w.advance(5);
    assert_eq!(
        w.client.try_contribute(&cid, &w.users[1]),
        Err(Ok(Error::PaymentWindowClosed))
    );
    w.client.settle_round(&cid);
    // cautions des victimes consommées (C chacune), le créateur encaisse 3C pour 1C payé
    assert_eq!(w.client.get_member(&cid, &w.users[1]).guarantee, C);
    assert_eq!(w.client.get_member(&cid, &w.users[2]).guarantee, C);
    assert_eq!(w.client.get_member(&cid, &w.users[0]).claimable, 3 * C);
    w.check();
}

#[test]
#[ignore = "bug: period=1 s / grace=0 accepté (écart au cadrage ≥ 60 s) : piège de démarrage, voir docs/QA-contrat.md I-2"]
fn periode_trop_courte_doit_etre_refusee() {
    let w = world(3);
    let r = w
        .client
        .try_create_circle(&w.users[0], &w.token.address, &C, &3, &1, &0, &2, &JOIN);
    assert_eq!(r, Err(Ok(Error::InvalidPeriod)));
}

// ---------- Arithmétique ----------

#[test]
fn cotisation_gigantesque_bloque_le_cercle_par_depassement() {
    // Constat M-1 : `deficit += contribution` n'est pas vérifié ; avec une cotisation ≈ i128::MAX/13
    // (acceptée à la création, aucune caution requise) le 2e tour fait paniquer `settle_round`.
    let w = world(12);
    let big = i128::MAX / 13;
    let cid = w.client.create_circle(
        &w.users[0],
        &w.token.address,
        &big,
        &12,
        &PERIOD,
        &GRACE,
        &0,
        &JOIN,
    );
    for u in &w.users[1..] {
        w.client.join(&cid, u);
    }
    w.client.start(&cid, &w.users[0]);
    w.advance(PERIOD + GRACE + 1);
    w.client.settle_round(&cid); // 12 défauts : 12/13 de i128::MAX, passe
    w.advance(PERIOD + GRACE + 1);
    assert!(
        w.client.try_settle_round(&cid).is_err(),
        "attendu : panique de dépassement"
    );
    assert_eq!(
        w.client.get_circle(&cid).round,
        1,
        "cercle figé au tour 1 pour toujours"
    );
}

#[test]
#[ignore = "bug: cotisation > i128::MAX/(n·n) acceptée puis dépassement non géré dans settle_round, voir docs/QA-contrat.md M-1"]
fn cotisation_gigantesque_doit_etre_refusee_a_la_creation() {
    let w = world(12);
    let r = w.client.try_create_circle(
        &w.users[0],
        &w.token.address,
        &(i128::MAX / 13),
        &12,
        &PERIOD,
        &GRACE,
        &0,
        &JOIN,
    );
    assert_eq!(r, Err(Ok(Error::InvalidAmount)));
}

// ---------- Isolation entre cercles partageant le même jeton ----------

#[test]
fn cercles_partageant_le_meme_jeton_restent_etanches() {
    let w = world(3);
    let a = w.started(3, 1);
    let b = w.started(3, 1);
    // A se termine et se vide complètement
    for _ in 0..3 {
        for u in &w.users {
            w.client.contribute(&a, u);
        }
        w.client.settle_round(&a);
    }
    for u in &w.users {
        w.client.claim(&a, u);
    }
    w.check();
    // B (3 cautions + rien d'autre) garde exactement ses fonds ; aucune créance croisée
    assert_eq!(w.bal(&w.id), 3 * C);
    for u in &w.users {
        assert_eq!(w.client.try_claim(&b, u), Err(Ok(Error::NothingToClaim)));
    }
    // un membre qui défaille en B ne peut pas se rembourser via A
    assert_eq!(
        w.client.try_claim(&a, &w.users[0]),
        Err(Ok(Error::NothingToClaim))
    );
}

// ---------- Ressources et TTL ----------

#[test]
fn ressources_a_12_membres_sous_les_limites_mainnet() {
    let w = world(12);
    let cid = w.started(12, 11);
    for u in &w.users {
        w.client.contribute(&cid, u);
    }
    let lim = InvocationResourceLimits::mainnet();
    let r = w.env.cost_estimate().resources();
    std::println!("contribute n=12 : {r:?}");
    assert!(r.instructions < lim.instructions / 2);
    w.client.settle_round(&cid);
    let r = w.env.cost_estimate().resources();
    std::println!("settle_round n=12 : {r:?} | limites {lim:?}");
    // le test natif sous-estime le coût Wasm : on exige une large marge
    assert!(
        r.instructions < lim.instructions / 4,
        "marge d'instructions insuffisante"
    );
    assert!(r.write_entries < lim.write_entries / 2);
    assert!(r.contract_events_size_bytes < lim.contract_events_size_bytes / 2);
}

#[test]
fn ttl_les_ecritures_courantes_ne_prolongent_pas_cercle_liste_et_instance() {
    // Constat M-2 : `contribute` ne prolonge que l'entrée du membre ; Circle, Members et l'instance
    // ne sont prolongés que par settle_round / join / extend_ttl. Sans gravité depuis la
    // restauration automatique (protocole 23) mais source de frais de restauration.
    let w = world(3);
    let cid = w.started(3, 0);
    w.advance_ledgers(160 * DAY);
    w.client.contribute(&cid, &w.users[1]);
    let ttl = |k: &DataKey| {
        w.env
            .as_contract(&w.id, || w.env.storage().persistent().get_ttl(k))
    };
    let member = ttl(&DataKey::Member(cid, w.users[1].clone()));
    let circle = ttl(&DataKey::Circle(cid));
    let inst = w
        .env
        .as_contract(&w.id, || w.env.storage().instance().get_ttl());
    assert!(member >= 30 * DAY);
    assert!(circle < 30 * DAY, "circle {circle}");
    assert!(inst < 30 * DAY, "instance {inst}");
}

#[test]
fn restauration_automatique_apres_longue_inactivite() {
    let w = world(3);
    let cid = w.started(3, 1);
    w.advance_ledgers(400 * DAY);
    // 400 jours sans écriture : les entrées sont « archivées » mais restaurées automatiquement
    w.pay_all(cid);
    w.client.settle_round(&cid);
    w.check();
    assert_eq!(w.client.get_member(&cid, &w.users[0]).claimable, 3 * C);
}

#[test]
fn aucune_fonction_d_administration_ni_upgrade() {
    // Garde-fou : l'interface publique du contrat ne contient pas de point d'entrée d'administration.
    let src = include_str!("lib.rs");
    for banned in [
        "upgrade",
        "set_admin",
        "update_current_contract_wasm",
        "withdraw_all",
    ] {
        assert!(!src.contains(banned), "point d'entrée suspect : {banned}");
    }
}
