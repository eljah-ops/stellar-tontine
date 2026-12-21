//! Audit interne : test différentiel contre un modèle de référence écrit indépendamment du contrat.
//!
//! Des séquences aléatoires d'actions (join, leave, cancel, start, contribute, settle_round, claim,
//! extend_ttl, avec temps et ledger aléatoires, appelants valides ou non) sont jouées à la fois sur le
//! contrat et sur le modèle. À chaque appel, le résultat (succès ou erreur typée précise) doit être
//! identique ; régulièrement, tous les soldes du contrat et les soldes réels du jeton doivent
//! correspondre au modèle. Tout échec non typé (panique, erreur de l'hôte) est un défaut.
//! Pas de dépendance ajoutée : générateur pseudo-aléatoire déterministe, graines fixes et rejouables.
#![cfg(test)]
extern crate std;

use crate::{Error, OrderMode, Status, Tontine, TontineClient};
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::{
    token::{StellarAssetClient, TokenClient},
    Address, Env,
};
use std::fmt::Debug;
use std::vec::Vec as StdVec;

const BAL: i128 = 1_000_000_000;
const DAY: u32 = 17_280;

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

#[derive(Clone, PartialEq, Debug)]
enum St {
    Open,
    Active,
    Completed,
    Cancelled,
}

#[derive(Clone, Default)]
struct U {
    known: bool,
    active: bool,
    guarantee: i128,
    claimable: i128,
    defaults: u32,
    paid: bool,
    /// Solde du jeton attendu.
    bal: i128,
}

struct Model {
    c: i128,
    mult: i128,
    n: usize,
    period: u64,
    grace: u64,
    st: St,
    members: StdVec<usize>,
    round: usize,
    round_start: u64,
    deficit: i128,
    u: StdVec<U>,
    /// Bénéficiaires successivement servis (ordre de réception constaté).
    served: StdVec<usize>,
}

type R<T> = Result<T, Error>;

impl Model {
    fn grace_end(&self) -> u64 {
        self.round_start + self.period + self.grace
    }
    fn join(&mut self, who: usize) -> R<()> {
        if self.st != St::Open {
            return Err(Error::NotOpen);
        }
        if self.members.len() >= self.n {
            return Err(Error::CircleFull);
        }
        if self.u[who].active {
            return Err(Error::AlreadyMember);
        }
        let g = self.c * self.mult;
        let u = &mut self.u[who];
        u.known = true;
        u.active = true;
        u.guarantee = g;
        u.paid = false;
        u.defaults = 0;
        u.bal -= g;
        self.members.push(who);
        Ok(())
    }
    fn leave(&mut self, who: usize, creator: usize) -> R<()> {
        if self.st != St::Open {
            return Err(Error::NotOpen);
        }
        if who == creator {
            return Err(Error::CreatorCannotLeave);
        }
        if !self.u[who].active {
            return Err(Error::NotMember);
        }
        self.members.retain(|m| *m != who);
        let u = &mut self.u[who];
        u.active = false;
        u.claimable += u.guarantee;
        u.guarantee = 0;
        Ok(())
    }
    fn cancel(&mut self) -> R<()> {
        if self.st != St::Open {
            return Err(Error::NotOpen);
        }
        for m in self.members.clone() {
            let u = &mut self.u[m];
            u.claimable += u.guarantee;
            u.guarantee = 0;
        }
        self.st = St::Cancelled;
        Ok(())
    }
    fn start(&mut self, caller: usize, now: u64) -> R<()> {
        if self.st != St::Open {
            return Err(Error::NotOpen);
        }
        if !self.u[caller].active {
            return Err(Error::NotMember);
        }
        if self.members.len() != self.n {
            return Err(Error::CircleNotFull);
        }
        self.st = St::Active;
        self.round = 0;
        self.round_start = now;
        Ok(())
    }
    fn contribute(&mut self, who: usize, now: u64) -> R<()> {
        if self.st != St::Active {
            return Err(Error::NotActive);
        }
        if !self.u[who].active {
            return Err(Error::NotMember);
        }
        if now > self.grace_end() {
            return Err(Error::PaymentWindowClosed);
        }
        if self.u[who].paid {
            return Err(Error::AlreadyPaid);
        }
        self.u[who].paid = true;
        self.u[who].bal -= self.c;
        Ok(())
    }
    fn all_paid(&self) -> bool {
        self.members.iter().all(|m| self.u[*m].paid)
    }
    fn settle(&mut self, now: u64) -> R<()> {
        if self.st != St::Active {
            return Err(Error::NotActive);
        }
        if !self.all_paid() && now <= self.grace_end() {
            return Err(Error::RoundNotOver);
        }
        let last = self.round + 1 == self.n;
        let mut pot = 0;
        for m in self.members.clone() {
            let c = self.c;
            let u = &mut self.u[m];
            if u.paid {
                pot += c;
            } else {
                u.defaults += 1;
                if u.guarantee >= c {
                    u.guarantee -= c;
                    pot += c;
                } else {
                    self.deficit += c;
                }
            }
            if last {
                u.claimable += u.guarantee;
                u.guarantee = 0;
            }
        }
        let b = self.members[self.round];
        self.u[b].claimable += pot;
        self.served.push(b);
        for m in self.members.clone() {
            self.u[m].paid = false;
        }
        if last {
            self.st = St::Completed;
        } else {
            self.round += 1;
            self.round_start = now;
        }
        Ok(())
    }
    fn claim(&mut self, who: usize) -> R<i128> {
        if !self.u[who].known {
            return Err(Error::NotMember);
        }
        let a = self.u[who].claimable;
        if a <= 0 {
            return Err(Error::NothingToClaim);
        }
        self.u[who].claimable = 0;
        self.u[who].bal += a;
        Ok(a)
    }
    /// Somme que le contrat doit détenir : cautions + créances + cotisations du tour en cours.
    fn held(&self) -> i128 {
        let mut t = 0;
        for u in &self.u {
            t += u.guarantee + u.claimable;
            if self.st == St::Active && u.active && u.paid {
                t += self.c;
            }
        }
        t
    }
}

fn same<T: PartialEq + Debug, C: Debug, I: Debug>(
    got: Result<Result<T, C>, Result<Error, I>>,
    exp: R<T>,
    what: &str,
) {
    match (&got, &exp) {
        (Ok(Ok(a)), Ok(b)) if a == b => {}
        (Err(Ok(a)), Err(b)) if a == b => {}
        _ => panic!("divergence contrat/modèle sur {what} : contrat {got:?}, modèle {exp:?}"),
    }
}

/// Renvoie (tours réglés, cercle terminé, cercle annulé) pour mesurer la couverture.
fn scenario(seed: u64) -> (usize, bool, bool) {
    let mut rng = Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1);
    let n = 3 + rng.below(10) as usize;
    let mult = 1 + rng.below(n as u64 - 1) as u32;
    let c = 1 + rng.below(1_000) as i128;
    let period = 60 + rng.below(1_000);
    let grace = 30 + rng.below(500);
    let nu = n + 3;

    let env = Env::default();
    env.mock_all_auths();
    let mut now: u64 = 1_000_000;
    env.ledger().set_timestamp(now);
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let token = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let users: StdVec<Address> = (0..nu).map(|_| Address::generate(&env)).collect();
    for u in &users {
        mint.mint(u, &BAL);
    }

    let mut m = Model {
        c,
        mult: mult as i128,
        n,
        period,
        grace,
        st: St::Open,
        members: StdVec::new(),
        round: 0,
        round_start: 0,
        deficit: 0,
        u: (0..nu)
            .map(|_| U {
                bal: BAL,
                ..U::default()
            })
            .collect(),
        served: StdVec::new(),
    };

    let cid = client.create_circle(
        &users[0],
        &token.address,
        &c,
        &(n as u32),
        &period,
        &grace,
        &mult,
        &OrderMode::Join,
    );
    m.join(0).unwrap();

    let compare_all = |m: &Model, tag: &str| {
        assert_eq!(token.balance(&id), m.held(), "conservation ({tag})");
        let total: i128 = users.iter().map(|u| token.balance(u)).sum::<i128>() + token.balance(&id);
        assert_eq!(total, nu as i128 * BAL, "jetons créés ou détruits ({tag})");
        for (i, u) in users.iter().enumerate() {
            assert_eq!(
                token.balance(u),
                m.u[i].bal,
                "solde utilisateur {i} ({tag})"
            );
            if let Ok(Ok(s)) = client.try_get_member(&cid, u) {
                let e = &m.u[i];
                assert_eq!(s.active, e.active, "actif {i} ({tag})");
                assert_eq!(s.guarantee, e.guarantee, "caution {i} ({tag})");
                assert_eq!(s.claimable, e.claimable, "créance {i} ({tag})");
                assert_eq!(s.defaults, e.defaults, "défauts {i} ({tag})");
                assert!(
                    s.guarantee >= 0 && s.guarantee <= c * mult as i128,
                    "caution hors bornes"
                );
                assert!(s.claimable >= 0);
            } else {
                assert!(
                    !m.u[i].known,
                    "membre connu du modèle mais pas du contrat ({tag})"
                );
            }
        }
        let circ = client.get_circle(&cid);
        assert_eq!(circ.deficit, m.deficit, "déficit ({tag})");
        let st = match m.st {
            St::Open => Status::Open,
            St::Active => Status::Active,
            St::Completed => Status::Completed,
            St::Cancelled => Status::Cancelled,
        };
        assert_eq!(circ.status, st, "statut ({tag})");
    };

    for step in 0..160 {
        // temps et ledger aléatoires
        match rng.below(10) {
            0..=3 => {}
            4..=6 => now += rng.below(period / 2 + 1),
            7..=8 => now += period + grace + 1 + rng.below(100),
            _ => {
                now += rng.below(400 * 86_400);
                let s = env.ledger().sequence();
                env.ledger()
                    .set_sequence_number(s + rng.below(250 * DAY as u64) as u32);
            }
        }
        env.ledger().set_timestamp(now);
        let who = rng.below(nu as u64) as usize;
        let a = &users[who];
        // pondération selon la phase pour avancer dans le cycle
        let act = match m.st {
            St::Open => [0, 0, 0, 1, 2, 3, 4, 4, 4, 5, 6, 7, 8][rng.below(13) as usize],
            St::Active => [4, 4, 4, 4, 4, 5, 5, 5, 6, 6, 7, 0, 1, 2, 3, 8][rng.below(16) as usize],
            _ => [6, 6, 7, 4, 5, 0, 1, 2, 3, 8][rng.below(10) as usize],
        };
        let tag = std::format!("graine {seed} pas {step} action {act} utilisateur {who}");
        match act {
            0 => same(client.try_join(&cid, a), m.join(who), &tag),
            1 => same(client.try_leave(&cid, a), m.leave(who, 0), &tag),
            2 if rng.below(8) == 0 => same(client.try_cancel(&cid), m.cancel(), &tag),
            3 | 2 => same(client.try_start(&cid, a), m.start(who, now), &tag),
            4 => same(client.try_contribute(&cid, a), m.contribute(who, now), &tag),
            5 => {
                if m.st == St::Active {
                    let exp = m.members[m.round];
                    if m.all_paid() || now > m.grace_end() {
                        let b = client.get_round_status(&cid).beneficiary;
                        assert_eq!(b, users[exp], "ordre de réception ({tag})");
                    }
                }
                same(client.try_settle_round(&cid), m.settle(now), &tag);
            }
            6 => same(client.try_claim(&cid, a), m.claim(who), &tag),
            7 => {
                client.extend_ttl(&cid);
            }
            _ => {}
        }
        if step % 8 == 0 || m.st == St::Completed {
            compare_all(&m, &tag);
        }
    }
    compare_all(&m, "fin");

    // Ordre de réception : les bénéficiaires servis suivent l'ordre d'arrivée figé, sans doublon.
    for (r, b) in m.served.iter().enumerate() {
        assert_eq!(*b, m.served[r]);
    }
    let mut seen = m.served.clone();
    seen.sort_unstable();
    seen.dedup();
    assert_eq!(
        seen.len(),
        m.served.len(),
        "un bénéficiaire servi deux fois"
    );

    // Vidange finale : tout le monde retire ; plus aucun fonds bloqué si le cercle est terminé ou annulé,
    // et aucun retrait n'excède ce que le modèle devait.
    if matches!(m.st, St::Completed | St::Cancelled) {
        for (i, u) in users.iter().enumerate() {
            same(client.try_claim(&cid, u), m.claim(i), "vidange");
            same(
                client.try_claim(&cid, u),
                m.claim(i),
                "vidange (2e retrait)",
            );
        }
        assert_eq!(token.balance(&id), 0, "fonds restés dans le contrat");
        assert_eq!(m.held(), 0);
    }
    (m.served.len(), m.st == St::Completed, m.st == St::Cancelled)
}

#[test]
fn modele_de_reference_sequences_aleatoires() {
    let (mut tours, mut finis, mut annules) = (0, 0, 0);
    for seed in 1..=14 {
        let (t, f, a) = scenario(seed);
        tours += t;
        finis += usize::from(f);
        annules += usize::from(a);
    }
    std::println!("couverture : {tours} tours réglés, {finis} cercles terminés, {annules} annulés");
    assert!(
        tours > 20 && finis >= 1,
        "séquences trop pauvres : {tours} tours, {finis} terminés"
    );
}

/// Cercles qui vont au bout : on force un chemin qui termine (la plupart des graines ci-dessus s'arrêtent
/// ou s'annulent avant), avec défauts aléatoires, pour exercer le règlement complet de 3 à 12 membres.
#[test]
fn modele_de_reference_cercles_menes_au_bout() {
    for seed in 100..130 {
        let mut rng = Rng(seed * 7919 + 13);
        let n = 3 + (seed as usize % 10);
        let mult = 1 + rng.below(n as u64 - 1) as u32;
        let c = 1 + rng.below(500) as i128;
        let env = Env::default();
        env.mock_all_auths();
        let mut now = 5_000_000u64;
        env.ledger().set_timestamp(now);
        let id = env.register(Tontine, ());
        let client = TontineClient::new(&env, &id);
        let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
        let token = TokenClient::new(&env, &sac.address());
        let mint = StellarAssetClient::new(&env, &sac.address());
        let users: StdVec<Address> = (0..n).map(|_| Address::generate(&env)).collect();
        for u in &users {
            mint.mint(u, &BAL);
        }
        let cid = client.create_circle(
            &users[0],
            &token.address,
            &c,
            &(n as u32),
            &100,
            &50,
            &mult,
            &OrderMode::Join,
        );
        for u in &users[1..] {
            client.join(&cid, u);
        }
        client.start(&cid, &users[n - 1]);
        // taux de défaut propre à chaque membre
        let rates: StdVec<u64> = (0..n).map(|_| rng.below(101)).collect();
        let mut paid_total = vec_zero(n);
        for round in 0..n {
            let mut all = true;
            for (i, u) in users.iter().enumerate() {
                if rng.below(100) >= rates[i] {
                    client.contribute(&cid, u);
                    paid_total[i] += c;
                } else {
                    all = false;
                }
            }
            if !all {
                now += 151;
                env.ledger().set_timestamp(now);
            }
            let st = client.get_round_status(&cid);
            assert_eq!(st.beneficiary, users[round], "ordre de réception");
            client.settle_round(&cid);
            assert_eq!(
                token.balance(&id),
                users
                    .iter()
                    .map(|u| {
                        let s = client.get_member(&cid, u);
                        s.guarantee + s.claimable
                    })
                    .sum::<i128>(),
                "conservation après le tour {round}"
            );
        }
        assert_eq!(client.get_circle(&cid).status, Status::Completed);
        let mut received = 0;
        for (i, u) in users.iter().enumerate() {
            let a = client.try_claim(&cid, u);
            if let Ok(Ok(v)) = a {
                received += v;
                assert_eq!(token.balance(u), BAL - c * mult as i128 - paid_total[i] + v);
                // jamais plus que ce qui a été déposé par l'ensemble du cercle
                assert!(v <= n as i128 * c + c * mult as i128);
            }
            assert!(client.try_claim(&cid, u).is_err(), "retrait double");
        }
        assert_eq!(token.balance(&id), 0);
        let deposited: i128 = paid_total.iter().sum::<i128>() + n as i128 * c * mult as i128;
        let consumed_for_defaults = deposited - received;
        assert_eq!(consumed_for_defaults, 0, "fonds perdus (seed {seed})");
    }
}

fn vec_zero(n: usize) -> StdVec<i128> {
    std::vec![0; n]
}
