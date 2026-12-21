import { useCallback, useEffect, useRef, useState } from 'react'
import { useContract } from '../contract'

export interface Query<T> {
  data?: T
  error?: unknown
  loading: boolean
  reload: () => void
}

/** Charge des données du contrat ; recharge à chaque écriture (abonnement du client). */
export function useQuery<T>(load: () => Promise<T>, deps: unknown[]): Query<T> {
  const { client } = useContract()
  const [state, setState] = useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true })
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })
  const [tick, setTick] = useState(0)

  useEffect(() => client.subscribe(() => setTick((t) => t + 1)), [client])
  // Sur la chaîne, d'autres comptes agissent : on rafraîchit régulièrement.
  useEffect(() => {
    if (client.mode !== 'chain') return
    const id = setInterval(() => setTick((t) => t + 1), 12_000)
    return () => clearInterval(id)
  }, [client])

  useEffect(() => {
    let alive = true
    loadRef.current().then(
      (data) => alive && setState({ data, loading: false }),
      (error) => alive && setState((s) => ({ data: s.data, error, loading: false })),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps])

  const reload = useCallback(() => {
    setState((s) => ({ data: s.data, loading: true }))
    setTick((t) => t + 1)
  }, [])
  return { ...state, reload }
}

/** Horloge du contrat, avancée localement chaque seconde. */
export function useNow(): number {
  const { client } = useContract()
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  const [tick, setTick] = useState(0)
  useEffect(() => client.subscribe(() => setTick((t) => t + 1)), [client])
  useEffect(() => {
    let alive = true
    client.now().then((n) => alive && setNow(n))
    return () => {
      alive = false
    }
  }, [client, tick])
  useEffect(() => {
    const id = setInterval(() => setNow((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}
