//! Tontine on-chain (Soroban) : un contrat, plusieurs cercles.
//!
//! Aucun trésorier : cotisations, cautions et cagnottes sont détenues par le
//! contrat. Les paiements sortants se font par `claim` (pull-payment) afin
//! qu'un compte sans trustline ne bloque jamais un cercle.
//!
//! ⚠️ Non audité, testnet uniquement. Le jeton est choisi par le créateur du
//! cercle : un faux jeton peut mentir, ne pas supposer que tout SEP-41 est sûr.
//!
//! Temps : `env.ledger().timestamp()` est en **secondes** (Protocole 30 : les
//! millisecondes n'existent qu'au niveau du consensus/XDR, pas pour Soroban).
#![no_std]

mod errors;
mod events;
mod storage;
mod types;

pub use errors::Error;
pub use types::{Circle, Member, OrderMode, RoundStatus, Status};

use soroban_sdk::{contract, contractimpl, token, Address, Env, Vec};

use events::*;
use storage::*;

pub const MIN_MEMBERS: u32 = 3;
pub const MAX_MEMBERS: u32 = 12;
/// Plafond de `period` et de `grace` : 365 jours (évite tout dépassement de `u64`).
pub const MAX_DURATION: u64 = 365 * 24 * 3600;
/// `period` minimale (secondes) : sous ce seuil, un créateur peut piéger les membres.
pub const MIN_PERIOD: u64 = 60;
/// `grace` minimale (secondes) : la fenêtre de paiement dure au moins `MIN_PERIOD + MIN_GRACE` = 90 s.
pub const MIN_GRACE: u64 = 30;
/// Caution minimale : au moins une cotisation.
pub const MIN_GUARANTEE_MULT: u32 = 1;
/// Plafond de la cotisation (unités de base du jeton) : 10^15, soit 100 millions d'unités à
/// 7 décimales. Garantit que tous les cumuls (n² × cotisation) tiennent largement dans un `i128`.
pub const MAX_CONTRIBUTION: i128 = 1_000_000_000_000_000;

#[contract]
pub struct Tontine;

fn now(env: &Env) -> u64 {
    env.ledger().timestamp()
}

fn grace_end(c: &Circle) -> u64 {
    // Pas de dépassement : period et grace sont plafonnés à 365 jours, round_start est un timestamp.
    c.round_start
        .saturating_add(c.period)
        .saturating_add(c.grace)
}

fn transfer(env: &Env, token: &Address, from: &Address, to: &Address, amount: i128) {
    if amount > 0 {
        token::Client::new(env, token).transfer(from, to, &amount);
    }
}

/// Ajoute `who` au cercle ouvert : état mis à jour AVANT le transfert de la caution.
fn join_inner(
    env: &Env,
    id: u32,
    circle: &Circle,
    members: &mut Vec<Address>,
    who: &Address,
) -> Result<(), Error> {
    if members.len() >= circle.max_members {
        return Err(Error::CircleFull);
    }
    let previous = find_member(env, id, who);
    if previous.as_ref().is_some_and(|m| m.active) {
        return Err(Error::AlreadyMember);
    }
    let guarantee = circle
        .contribution
        .checked_mul(circle.guarantee_mult as i128)
        .ok_or(Error::InvalidAmount)?;
    set_member(
        env,
        id,
        who,
        &Member {
            active: true,
            guarantee,
            defaults: 0,
            claimable: previous.map_or(0, |m| m.claimable),
            paid_round: 0,
        },
    );
    members.push_back(who.clone());
    set_members(env, id, members);
    transfer(
        env,
        &circle.token,
        who,
        &env.current_contract_address(),
        guarantee,
    );
    Joined {
        circle_id: id,
        member: who.clone(),
    }
    .publish(env);
    Ok(())
}

#[contractimpl]
impl Tontine {
    /// Crée un cercle `Open`; le créateur le rejoint (et dépose sa caution).
    #[allow(clippy::too_many_arguments)]
    pub fn create_circle(
        env: Env,
        creator: Address,
        token: Address,
        contribution: i128,
        max_members: u32,
        period: u64,
        grace: u64,
        guarantee_mult: u32,
        order_mode: OrderMode,
    ) -> Result<u32, Error> {
        creator.require_auth();
        if contribution <= 0 {
            return Err(Error::InvalidAmount);
        }
        if contribution > MAX_CONTRIBUTION {
            return Err(Error::ContributionTooLarge);
        }
        if !(MIN_MEMBERS..=MAX_MEMBERS).contains(&max_members) {
            return Err(Error::InvalidMembers);
        }
        if !(MIN_PERIOD..=MAX_DURATION).contains(&period)
            || !(MIN_GRACE..=MAX_DURATION).contains(&grace)
        {
            return Err(Error::InvalidPeriod);
        }
        if guarantee_mult < MIN_GUARANTEE_MULT {
            return Err(Error::GuaranteeTooLow);
        }
        if guarantee_mult > max_members - 1 {
            return Err(Error::InvalidGuarantee);
        }
        // Borne les montants : cagnotte (n × cotisation) et caution tiennent dans i128.
        let pot_max = contribution
            .checked_mul(max_members as i128)
            .ok_or(Error::InvalidAmount)?;
        contribution
            .checked_mul(guarantee_mult as i128)
            .and_then(|g| g.checked_add(pot_max))
            .ok_or(Error::InvalidAmount)?;

        let id = next_id(&env);
        let circle = Circle {
            creator: creator.clone(),
            token: token.clone(),
            contribution,
            max_members,
            period,
            grace,
            guarantee_mult,
            order_mode,
            status: Status::Open,
            round: 0,
            round_start: 0,
            deficit: 0,
        };
        set_circle(&env, id, &circle);
        CircleCreated {
            circle_id: id,
            creator: creator.clone(),
            token,
            contribution,
            max_members,
        }
        .publish(&env);
        let mut members = Vec::new(&env);
        join_inner(&env, id, &circle, &mut members, &creator)?;
        Ok(id)
    }

    /// Rejoint un cercle ouvert en déposant la caution.
    pub fn join(env: Env, circle_id: u32, member: Address) -> Result<(), Error> {
        member.require_auth();
        let circle = get_circle(&env, circle_id)?;
        if circle.status != Status::Open {
            return Err(Error::NotOpen);
        }
        let mut members = get_members(&env, circle_id);
        join_inner(&env, circle_id, &circle, &mut members, &member)
    }

    /// Quitte un cercle encore ouvert; la caution devient retirable via `claim`.
    pub fn leave(env: Env, circle_id: u32, member: Address) -> Result<(), Error> {
        member.require_auth();
        let circle = get_circle(&env, circle_id)?;
        if circle.status != Status::Open {
            return Err(Error::NotOpen);
        }
        if member == circle.creator {
            return Err(Error::CreatorCannotLeave);
        }
        let mut m = active_member(&env, circle_id, &member)?;
        let mut members = get_members(&env, circle_id);
        let idx = members.first_index_of(&member).ok_or(Error::NotMember)?;
        members.remove(idx);
        set_members(&env, circle_id, &members);
        m.active = false;
        m.claimable = m
            .claimable
            .checked_add(m.guarantee)
            .ok_or(Error::InvalidAmount)?;
        m.guarantee = 0;
        set_member(&env, circle_id, &member, &m);
        Left { circle_id, member }.publish(&env);
        Ok(())
    }

    /// Annule un cercle encore ouvert (créateur seulement); toutes les cautions deviennent retirables.
    pub fn cancel(env: Env, circle_id: u32) -> Result<(), Error> {
        let mut circle = get_circle(&env, circle_id)?;
        circle.creator.require_auth();
        if circle.status != Status::Open {
            return Err(Error::NotOpen);
        }
        let members = get_members(&env, circle_id);
        for addr in members.iter() {
            let mut m = active_member(&env, circle_id, &addr)?;
            m.claimable = m
                .claimable
                .checked_add(m.guarantee)
                .ok_or(Error::InvalidAmount)?;
            m.guarantee = 0;
            set_member(&env, circle_id, &addr, &m);
        }
        circle.status = Status::Cancelled;
        set_circle(&env, circle_id, &circle);
        Cancelled { circle_id }.publish(&env);
        Ok(())
    }

    /// Démarre un cercle plein : fige l'ordre des bénéficiaires et ouvre le tour 0.
    pub fn start(env: Env, circle_id: u32, caller: Address) -> Result<(), Error> {
        caller.require_auth();
        let mut circle = get_circle(&env, circle_id)?;
        if circle.status != Status::Open {
            return Err(Error::NotOpen);
        }
        active_member(&env, circle_id, &caller)?;
        let members = get_members(&env, circle_id);
        if members.len() != circle.max_members {
            return Err(Error::CircleNotFull);
        }
        circle.status = Status::Active;
        circle.round = 0;
        circle.round_start = now(&env);
        set_circle(&env, circle_id, &circle);
        Started {
            circle_id,
            order: members,
        }
        .publish(&env);
        Ok(())
    }

    /// Cotise pour le tour en cours (jusqu'à la fin du délai de grâce).
    pub fn contribute(env: Env, circle_id: u32, member: Address) -> Result<(), Error> {
        member.require_auth();
        let circle = get_circle(&env, circle_id)?;
        if circle.status != Status::Active {
            return Err(Error::NotActive);
        }
        let mut m = active_member(&env, circle_id, &member)?;
        if now(&env) > grace_end(&circle) {
            return Err(Error::PaymentWindowClosed);
        }
        if m.paid_round == circle.round + 1 {
            return Err(Error::AlreadyPaid);
        }
        // Effets avant interaction.
        m.paid_round = circle.round + 1;
        set_member(&env, circle_id, &member, &m);
        bump_core(&env, circle_id);
        transfer(
            &env,
            &circle.token,
            &member,
            &env.current_contract_address(),
            circle.contribution,
        );
        Contributed {
            circle_id,
            round: circle.round,
            member,
            amount: circle.contribution,
        }
        .publish(&env);
        Ok(())
    }

    /// Clôt le tour courant. Sans permission : n'importe qui peut l'appeler dès que
    /// tous ont payé, ou une fois échéance + grâce dépassées.
    pub fn settle_round(env: Env, circle_id: u32) -> Result<(), Error> {
        let mut circle = get_circle(&env, circle_id)?;
        if circle.status != Status::Active {
            return Err(Error::NotActive);
        }
        let members = get_members(&env, circle_id);
        let round = circle.round;
        let mut all_paid = true;
        for addr in members.iter() {
            if active_member(&env, circle_id, &addr)?.paid_round != round + 1 {
                all_paid = false;
                break;
            }
        }
        if !all_paid && now(&env) <= grace_end(&circle) {
            return Err(Error::RoundNotOver);
        }

        let beneficiary = members.get(round).ok_or(Error::NotMember)?;
        let is_last = round + 1 == circle.max_members;
        let mut pot: i128 = 0;
        let mut bene_state: Option<Member> = None;

        for addr in members.iter() {
            let mut m = active_member(&env, circle_id, &addr)?;
            if m.paid_round == round + 1 {
                pot = pot
                    .checked_add(circle.contribution)
                    .ok_or(Error::InvalidAmount)?;
            } else {
                m.defaults += 1;
                let covered = m.guarantee >= circle.contribution;
                if covered {
                    m.guarantee -= circle.contribution;
                    pot = pot
                        .checked_add(circle.contribution)
                        .ok_or(Error::InvalidAmount)?;
                } else {
                    circle.deficit = circle
                        .deficit
                        .checked_add(circle.contribution)
                        .ok_or(Error::InvalidAmount)?;
                }
                Defaulted {
                    circle_id,
                    round,
                    member: addr.clone(),
                    covered,
                }
                .publish(&env);
            }
            if is_last {
                m.claimable = m
                    .claimable
                    .checked_add(m.guarantee)
                    .ok_or(Error::InvalidAmount)?;
                m.guarantee = 0;
            }
            if addr == beneficiary {
                bene_state = Some(m);
            } else {
                set_member(&env, circle_id, &addr, &m);
            }
        }

        let mut b = bene_state.ok_or(Error::NotMember)?;
        b.claimable = b.claimable.checked_add(pot).ok_or(Error::InvalidAmount)?;
        set_member(&env, circle_id, &beneficiary, &b);

        RoundSettled {
            circle_id,
            round,
            beneficiary,
            pot,
        }
        .publish(&env);

        if is_last {
            circle.status = Status::Completed;
            Completed { circle_id }.publish(&env);
        } else {
            circle.round = round + 1;
            circle.round_start = now(&env);
        }
        set_circle(&env, circle_id, &circle);
        Ok(())
    }

    /// Retire le solde dû (cagnotte, caution remboursée). Remise à zéro AVANT le transfert.
    pub fn claim(env: Env, circle_id: u32, member: Address) -> Result<i128, Error> {
        member.require_auth();
        let circle = get_circle(&env, circle_id)?;
        let mut m = find_member(&env, circle_id, &member).ok_or(Error::NotMember)?;
        let amount = m.claimable;
        if amount <= 0 {
            return Err(Error::NothingToClaim);
        }
        m.claimable = 0;
        set_member(&env, circle_id, &member, &m);
        bump_core(&env, circle_id);
        transfer(
            &env,
            &circle.token,
            &env.current_contract_address(),
            &member,
            amount,
        );
        Claimed {
            circle_id,
            member,
            amount,
        }
        .publish(&env);
        Ok(amount)
    }

    /// Prolonge le TTL d'un cercle (sans permission) pour éviter son archivage.
    pub fn extend_ttl(env: Env, circle_id: u32) -> Result<(), Error> {
        get_circle(&env, circle_id)?;
        let members = get_members(&env, circle_id);
        bump_circle(&env, circle_id, &members);
        Ok(())
    }

    // ---- Lectures ----

    pub fn get_circle(env: Env, circle_id: u32) -> Result<Circle, Error> {
        get_circle(&env, circle_id)
    }

    /// Membres actifs, dans l'ordre d'arrivée (ordre de passage une fois le cercle démarré).
    pub fn get_members(env: Env, circle_id: u32) -> Result<Vec<Address>, Error> {
        get_circle(&env, circle_id)?;
        Ok(get_members(&env, circle_id))
    }

    /// État d'un membre, dont le compteur public de défauts.
    pub fn get_member(env: Env, circle_id: u32, member: Address) -> Result<Member, Error> {
        get_circle(&env, circle_id)?;
        find_member(&env, circle_id, &member).ok_or(Error::NotMember)
    }

    pub fn get_round_status(env: Env, circle_id: u32) -> Result<RoundStatus, Error> {
        let circle = get_circle(&env, circle_id)?;
        if circle.status != Status::Active {
            return Err(Error::NotActive);
        }
        let members = get_members(&env, circle_id);
        let beneficiary = members.get(circle.round).ok_or(Error::NotMember)?;
        let mut paid = Vec::new(&env);
        for addr in members.iter() {
            let m = active_member(&env, circle_id, &addr)?;
            paid.push_back((addr, m.paid_round == circle.round + 1));
        }
        Ok(RoundStatus {
            round: circle.round,
            beneficiary,
            deadline: circle.round_start + circle.period,
            grace_end: grace_end(&circle),
            paid,
        })
    }

    pub fn circle_count(env: Env) -> u32 {
        count(&env)
    }
}

#[cfg(test)]
mod test;
#[cfg(test)]
mod test_adversarial;
#[cfg(test)]
mod test_menaces;
#[cfg(test)]
mod test_proprietes;
