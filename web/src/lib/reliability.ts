import type { ContractClient } from '../contract/client'
import type { Circle } from '../contract/types'

export interface Standing {
  circle: Circle
  /** Tours déjà clôturés dans ce cercle. */
  rounds: number
  defaults: number
}

export interface Profile {
  standings: Standing[]
  rounds: number
  defaults: number
}

/** Tours clôturés d'un cercle : seuls ces tours comptent pour la fiabilité. */
export const closedRounds = (c: Circle) => (c.status === 'Completed' ? c.maxMembers : c.status === 'Active' ? c.round : 0)

/** Part de tours payés à l'heure, en pourcentage ; null tant qu'aucun tour n'est clôturé. */
export const onTimeRate = (rounds: number, defaults: number) => (rounds > 0 ? Math.round(((rounds - defaults) / rounds) * 100) : null)

const TTL = 30_000
const MAX_PARALLEL = 4
let cached: { at: number; mode: string; circles: Promise<Circle[]> } | null = null
const memberCache = new Map<string, { at: number; defaults: Promise<number> }>()

function circles(client: ContractClient): Promise<Circle[]> {
  if (!cached || cached.mode !== client.mode || Date.now() - cached.at > TTL) {
    cached = { at: Date.now(), mode: client.mode, circles: client.listCircles() }
    cached.circles.catch(() => (cached = null))
  }
  return cached.circles
}

/** Exécute les tâches avec au plus MAX_PARALLEL requêtes simultanées (le RPC public limite le débit). */
async function pool<T, R>(items: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(MAX_PARALLEL, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    }),
  )
  return out
}

/** Agrège, en lecture seule, les cercles qu'une adresse a rejoints et ses défauts publics (`get_member`). */
export async function loadProfile(client: ContractClient, who: string): Promise<Profile> {
  const mine = (await circles(client)).filter((c) => c.members.includes(who))
  const standings = await pool(mine, async (circle): Promise<Standing> => {
    const key = `${client.mode}:${circle.id}:${who}`
    let hit = memberCache.get(key)
    if (!hit || Date.now() - hit.at > TTL) {
      hit = { at: Date.now(), defaults: client.getMember(circle.id, who).then((m) => m?.defaults ?? 0) }
      memberCache.set(key, hit)
    }
    return { circle, rounds: closedRounds(circle), defaults: await hit.defaults }
  })
  return {
    standings,
    rounds: standings.reduce((a, s) => a + s.rounds, 0),
    defaults: standings.reduce((a, s) => a + s.defaults, 0),
  }
}
