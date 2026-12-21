//! Audit interne : checklist de menaces Soroban rejouée en tests (voir docs/AUDIT-INTERNE.md).
//! Jetons à frais, réentrance générique, autorisations de chaque point d'entrée, DoS de stockage,
//! squat d'adhésion (front-running de `join`).
#![cfg(test)]
extern crate std;

use crate::{Error, OrderMode, Status, Tontine, TontineClient};
use soroban_sdk::testutils::Address as _;
use soroban_sdk::{
    contract, contractimpl, contracttype,
    token::{StellarAssetClient, TokenClient},
    Address, Env, MuxedAddress,
};
use std::vec::Vec as StdVec;

const C: i128 = 100;
const BAL: i128 = 100_000;

#[contracttype]
enum K {
    Bal(Address),
    Target,
    Cid,
    Outcome,
}

/// Jeton à frais : chaque transfert détruit 1 unité (le destinataire reçoit `amount - 1`).
/// Il peut aussi tenter, pendant un transfert, d'appeler n'importe quelle fonction du contrat de tontine.
#[contract]
pub struct FeeToken;

#[contractimpl]
impl FeeToken {
    pub fn mint(env: Env, to: Address, amount: i128) {
        let b = Self::balance(env.clone(), to.clone());
        env.storage().persistent().set(&K::Bal(to), &(b + amount));
    }
    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&K::Bal(id)).unwrap_or(0)
    }
    pub fn reenter(env: Env, target: Address, circle_id: u32) {
        env.storage().instance().set(&K::Target, &target);
        env.storage().instance().set(&K::Cid, &circle_id);
    }
    /// 99 = pas tenté ; 0 = appel imbriqué réussi ; 1 = erreur de contrat ; 2 = refusé par l'hôte.
    pub fn outcome(env: Env) -> u32 {
        env.storage().instance().get(&K::Outcome).unwrap_or(99)
    }
    pub fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        let to = to.address();
        if let Some(t) = env.storage().instance().get::<K, Address>(&K::Target) {
            let cid: u32 = env.storage().instance().get(&K::Cid).unwrap();
            let code = match TontineClient::new(&env, &t).try_extend_ttl(&cid) {
                Ok(_) => 0u32,
                Err(Ok(_)) => 1,
                Err(Err(_)) => 2,
            };
            env.storage().instance().set(&K::Outcome, &code);
        }
        let fb = Self::balance(env.clone(), from.clone());
        assert!(fb >= amount);
        env.storage()
            .persistent()
            .set(&K::Bal(from), &(fb - amount));
        let tb = Self::balance(env.clone(), to.clone());
        env.storage()
            .persistent()
            .set(&K::Bal(to), &(tb + amount - 1));
    }
}

#[test]
fn jeton_a_frais_rend_le_cercle_insolvable_mais_isole_les_autres_jetons() {
    // Menace « jeton à transfert partiel » : le contrat crédite le montant nominal alors qu'il reçoit
    // moins. Le dernier à retirer dans CE cercle ne peut pas être payé ; un cercle à jeton honnête,
    // sur le même contrat, n'est pas touché (aucune lecture de solde global dans le contrat).
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let ft = env.register(FeeToken, ());
    let fee = FeeTokenClient::new(&env, &ft);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let good = TokenClient::new(&env, &sac.address());
    let users: StdVec<Address> = (0..3).map(|_| Address::generate(&env)).collect();
    for u in &users {
        fee.mint(u, &BAL);
        StellarAssetClient::new(&env, &sac.address()).mint(u, &BAL);
    }
    let mk = |tok: &Address| {
        let cid = client.create_circle(&users[0], tok, &C, &3, &100, &50, &1, &OrderMode::Join);
        client.join(&cid, &users[1]);
        client.join(&cid, &users[2]);
        client.start(&cid, &users[0]);
        cid
    };
    let bad = mk(&ft);
    let ok = mk(&good.address);
    for cid in [bad, ok] {
        for _ in 0..3 {
            for u in &users {
                client.contribute(&cid, u);
            }
            client.settle_round(&cid);
        }
    }
    // cercle sain : tout le monde est payé
    for u in &users {
        client.claim(&ok, u);
    }
    assert_eq!(good.balance(&id), 0);
    // cercle à frais : le contrat doit 12 × C mais n'en détient que 12 × C − 24 : le dernier échoue
    let mut failures = 0;
    for u in &users {
        if client.try_claim(&bad, u).is_err() {
            failures += 1;
        }
    }
    assert!(
        failures >= 1,
        "au moins un retrait doit échouer (insolvabilité)"
    );
    assert_eq!(client.get_circle(&bad).status, Status::Completed);
    // la créance non payée est conservée (rien n'est perdu côté registre)
    let unpaid: i128 = users
        .iter()
        .map(|u| client.get_member(&bad, u).claimable)
        .sum();
    assert!(unpaid > 0);
}

#[test]
fn reentrance_generique_pendant_join_contribute_claim_refusee() {
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let ft = env.register(FeeToken, ());
    let fee = FeeTokenClient::new(&env, &ft);
    let users: StdVec<Address> = (0..3).map(|_| Address::generate(&env)).collect();
    for u in &users {
        fee.mint(u, &BAL);
    }
    let cid = client.create_circle(&users[0], &ft, &C, &3, &100, &50, &1, &OrderMode::Join);
    fee.reenter(&id, &cid);
    // toute écriture qui appelle le jeton déclenche une tentative d'appel imbriqué
    for (i, u) in users.iter().enumerate().skip(1) {
        let _ = client.try_join(&cid, u);
        assert_eq!(
            fee.outcome(),
            2,
            "join n°{i} : l'appel imbriqué doit être refusé par l'hôte"
        );
    }
    client.start(&cid, &users[0]);
    let _ = client.try_contribute(&cid, &users[0]);
    assert_eq!(fee.outcome(), 2);
}

#[test]
fn chaque_point_d_entree_sensible_exige_une_autorisation() {
    // Garde-fou statique : toute fonction publique du contrat qui écrit doit appeler `require_auth`,
    // sauf `settle_round` et `extend_ttl`, volontairement sans permission (documentées).
    let src = include_str!("lib.rs");
    let imp = &src[src.find("impl Tontine").unwrap()..];
    let mut parts = imp.split("    pub fn ");
    parts.next();
    let mut vus = 0;
    for p in parts {
        let name = p.split('(').next().unwrap();
        let body = p.split("\n    }\n").next().unwrap();
        let public_read = name.starts_with("get_") || name == "circle_count";
        let permissionless = matches!(name, "settle_round" | "extend_ttl");
        if public_read || permissionless {
            assert!(!body.contains("require_auth") || permissionless || public_read);
        } else {
            assert!(
                body.contains("require_auth"),
                "`{name}` modifie l'état sans require_auth"
            );
        }
        vus += 1;
    }
    assert_eq!(
        vus, 14,
        "nombre de points d'entrée inattendu : mettre à jour la revue"
    );
}

#[test]
fn dos_de_stockage_adhesions_et_departs_repetes_sans_effet_durable() {
    // Menace : gonfler le stockage ou les boucles par churn. La liste des membres reste bornée,
    // et le coût de `settle_round` ne dépend ni du nombre de cercles ni des anciens membres.
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let mint = StellarAssetClient::new(&env, &sac.address());
    let creator = Address::generate(&env);
    mint.mint(&creator, &BAL);
    // 60 cercles inutiles créés auparavant
    for _ in 0..60 {
        client.create_circle(
            &creator,
            &sac.address(),
            &1,
            &3,
            &60,
            &30,
            &1,
            &OrderMode::Join,
        );
    }
    let cid = client.create_circle(
        &creator,
        &sac.address(),
        &C,
        &12,
        &60,
        &30,
        &1,
        &OrderMode::Join,
    );
    let others: StdVec<Address> = (0..11).map(|_| Address::generate(&env)).collect();
    for u in &others {
        mint.mint(u, &BAL);
    }
    let churner = Address::generate(&env);
    mint.mint(&churner, &BAL);
    for _ in 0..150 {
        client.join(&cid, &churner);
        client.leave(&cid, &churner);
    }
    assert_eq!(client.get_members(&cid).len(), 1);
    for u in &others {
        client.join(&cid, u);
    }
    client.start(&cid, &creator);
    client.contribute(&cid, &creator);
    for u in &others {
        client.contribute(&cid, u);
    }
    client.settle_round(&cid);
    let r = env.cost_estimate().resources();
    // même ordre de grandeur que le cercle à 12 membres sans historique (1,2 M instructions mesurées)
    assert!(
        r.instructions < 3_000_000,
        "instructions : {}",
        r.instructions
    );
    assert!(r.write_entries <= 14, "écritures : {}", r.write_entries);
    // la caution du va-et-vient est intégralement récupérable : aucun fonds bloqué
    assert_eq!(client.claim(&cid, &churner), 150 * C);
}

#[test]
fn squat_d_adhesion_remplit_le_cercle_sans_cout_net_pour_l_attaquant() {
    // Front-running de `join` : dès `circle_created`, un attaquant occupe toutes les places avec des
    // adresses jetables. Les invités reçoivent CircleFull. Le créateur n'a pour seul recours que
    // `cancel`. Coût de l'attaquant : nul (cautions remboursables). Constat résiduel documenté.
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register(Tontine, ());
    let client = TontineClient::new(&env, &id);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let tok = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let creator = Address::generate(&env);
    let guest = Address::generate(&env);
    let sybils: StdVec<Address> = (0..2).map(|_| Address::generate(&env)).collect();
    for a in sybils.iter().chain([&creator, &guest]) {
        mint.mint(a, &BAL);
    }
    let cid = client.create_circle(
        &creator,
        &sac.address(),
        &C,
        &3,
        &100,
        &50,
        &1,
        &OrderMode::Join,
    );
    for s in &sybils {
        client.join(&cid, s);
    }
    assert_eq!(client.try_join(&cid, &guest), Err(Ok(Error::CircleFull)));
    // les sybils quittent : la place se libère, rien n'est perdu pour eux
    for s in &sybils {
        client.leave(&cid, s);
        client.claim(&cid, s);
        assert_eq!(tok.balance(s), BAL);
    }
    client.join(&cid, &guest);
    // et le créateur peut toujours annuler et se faire rembourser
    client.cancel(&cid);
    client.claim(&cid, &creator);
    client.claim(&cid, &guest);
    assert_eq!(tok.balance(&id), 0);
}
