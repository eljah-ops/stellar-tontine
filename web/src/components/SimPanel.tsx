import { useContract } from '../contract'
import { useNow } from '../lib/hooks'
import { formatDate } from '../lib/format'
import { toStroops } from '../contract/mock'
import { useWallet } from '../wallet/WalletContext'
import { useToast } from './Toasts'

/** Outils de démonstration, visibles uniquement avec le client simulé. */
export function SimPanel() {
  const { client, sim } = useContract()
  const { session } = useWallet()
  const now = useNow()
  const toast = useToast()
  if (!sim) return null
  const steps: [string, number][] = [
    ['+1 heure', 3600],
    ['+1 jour', 86_400],
    ['+1 semaine', 604_800],
  ]
  return (
    <section className="simpanel" aria-labelledby="sim-title">
      <div>
        <h2 id="sim-title">Outils de démonstration</h2>
        <p className="muted" style={{ fontSize: '0.9rem' }}>
          Horloge simulée : <span className="num">{formatDate(now)}</span>. Avancez le temps pour provoquer
          échéances, délais de grâce et défauts.
        </p>
      </div>
      <div className="row">
        {steps.map(([label, s]) => (
          <button key={label} className="btn btn-small" onClick={() => sim.advanceTime(s)}>
            {label}
          </button>
        ))}
      </div>
      {session && (
        <div className="row">
          {client.tokens.map((t) => (
            <button
              key={t.address}
              className="btn btn-small"
              onClick={() => {
                sim.faucet(t.address, session.address, toStroops(100))
                toast.success(`+100 ${t.symbol} simulés sur votre compte`)
              }}
            >
              +100 {t.symbol} (faucet simulée)
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
