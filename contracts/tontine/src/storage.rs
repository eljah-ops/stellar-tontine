use crate::errors::Error;
use crate::types::{Circle, Member};
use soroban_sdk::{contracttype, Address, Env, Vec};

/// ~17 280 ledgers par jour (5 s par ledger).
const DAY: u32 = 17_280;
/// Si le TTL descend sous 30 jours, on le remonte...
const TTL_THRESHOLD: u32 = 30 * DAY;
/// ... à 180 jours (plafonné par le réseau au TTL max).
const TTL_EXTEND_TO: u32 = 180 * DAY;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// Instance : nombre de cercles créés.
    Count,
    /// Persistant : `Circle`.
    Circle(u32),
    /// Persistant : `Vec<Address>` des membres actifs (ordre = arrivée, puis ordre de passage).
    Members(u32),
    /// Persistant : `Member`.
    Member(u32, Address),
}

pub fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

pub fn next_id(env: &Env) -> u32 {
    let n: u32 = env.storage().instance().get(&DataKey::Count).unwrap_or(0);
    env.storage().instance().set(&DataKey::Count, &(n + 1));
    bump_instance(env);
    n
}

pub fn count(env: &Env) -> u32 {
    env.storage().instance().get(&DataKey::Count).unwrap_or(0)
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

pub fn get_circle(env: &Env, id: u32) -> Result<Circle, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Circle(id))
        .ok_or(Error::CircleNotFound)
}

pub fn set_circle(env: &Env, id: u32, c: &Circle) {
    let k = DataKey::Circle(id);
    env.storage().persistent().set(&k, c);
    bump(env, &k);
}

pub fn get_members(env: &Env, id: u32) -> Vec<Address> {
    env.storage()
        .persistent()
        .get(&DataKey::Members(id))
        .unwrap_or_else(|| Vec::new(env))
}

pub fn set_members(env: &Env, id: u32, m: &Vec<Address>) {
    let k = DataKey::Members(id);
    env.storage().persistent().set(&k, m);
    bump(env, &k);
}

pub fn find_member(env: &Env, id: u32, who: &Address) -> Option<Member> {
    env.storage()
        .persistent()
        .get(&DataKey::Member(id, who.clone()))
}

/// Membre actif ou `NotMember`.
pub fn active_member(env: &Env, id: u32, who: &Address) -> Result<Member, Error> {
    match find_member(env, id, who) {
        Some(m) if m.active => Ok(m),
        _ => Err(Error::NotMember),
    }
}

pub fn set_member(env: &Env, id: u32, who: &Address, m: &Member) {
    let k = DataKey::Member(id, who.clone());
    env.storage().persistent().set(&k, m);
    bump(env, &k);
}

/// Prolonge le TTL d'un cercle entier (cercle, liste, membres).
pub fn bump_circle(env: &Env, id: u32, members: &Vec<Address>) {
    bump(env, &DataKey::Circle(id));
    bump(env, &DataKey::Members(id));
    for a in members.iter() {
        bump(env, &DataKey::Member(id, a));
    }
    bump_instance(env);
}

/// Prolonge le TTL du cercle, de la liste des membres et de l'instance (sans parcourir les membres).
pub fn bump_core(env: &Env, id: u32) {
    bump(env, &DataKey::Circle(id));
    bump(env, &DataKey::Members(id));
    bump_instance(env);
}
