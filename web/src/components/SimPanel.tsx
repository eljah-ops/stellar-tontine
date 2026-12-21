import { useContract } from '../contract'
import { useI18n } from '../i18n'
import { useNow } from '../lib/hooks'
import { formatDate } from '../lib/format'
import { toStroops } from '../contract/mock'
import { useWallet } from '../wallet/WalletContext'
import { useToast } from './Toasts'

/** Outils de démonstration, visibles uniquement avec le client simulé. */
export function SimPanel() {
  const { client, sim } = useContract()
  const { session } = useWallet()
  const { t } = useI18n()
  const now = useNow()
  const toast = useToast()
  if (!sim) return null
  const steps: [string, number][] = [
    [t('sim.h'), 3600],
    [t('sim.d'), 86_400],
    [t('sim.w'), 604_800],
  ]
  return (
    <section className="simpanel" aria-labelledby="sim-title">
      <div>
        <h2 id="sim-title">{t('sim.title')}</h2>
        <p className="muted" style={{ fontSize: '0.9rem' }}>
          {t('sim.clock', { date: formatDate(now) })}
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
          {client.tokens.map((tk) => (
            <button
              key={tk.address}
              className="btn btn-small"
              onClick={() => {
                sim.faucet(tk.address, session.address, toStroops(100))
                toast.success(t('sim.faucet.done', { symbol: tk.symbol }))
              }}
            >
              {t('sim.faucet', { symbol: tk.symbol })}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
