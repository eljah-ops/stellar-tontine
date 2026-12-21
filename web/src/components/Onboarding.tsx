import { useState } from 'react'
import { CONFIG } from '../config'
import { useContract } from '../contract'
import { addDusdTrustline, fetchAccountStatus, fundWithFriendbot } from '../lib/account'
import { describeError } from '../lib/errors'
import { formatAmount } from '../lib/format'
import { useQuery } from '../lib/hooks'
import { useWallet } from '../wallet/WalletContext'
import { useToast } from './Toasts'
import { IconCheck } from './Icons'
import { Spinner } from './ui'

/** Accueil d'un compte testnet : XLM (friendbot) → ligne de confiance DUSD → réception de DUSD. */
export function Onboarding() {
  const { client } = useContract()
  const { session } = useWallet()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const address = session?.address
  const status = useQuery(async () => (address ? fetchAccountStatus(address) : null), [address])
  const dusd = useQuery(async () => (address ? client.balanceOf(CONFIG.dusd.sacContractId, address) : 0n), [client, address])

  if (client.mode !== 'chain' || !address || session?.source === 'demo') return null
  if (status.loading && !status.data) return <div className="skeleton" style={{ height: 120, marginBottom: 16 }} aria-busy="true" />
  const st = status.data
  const bal = dusd.data ?? 0n
  const ready = !!st?.funded && st.trustline && bal > 0n
  if (ready || !st) return null

  async function act(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key)
    try {
      await fn()
      toast.success(ok)
      status.reload()
      dusd.reload()
    } catch (e) {
      toast.failure(describeError(e))
    } finally {
      setBusy(null)
    }
  }

  const cmd = `DUSD_ISSUER_SECRET=… npm run mint-dusd -- ${address} 100`
  return (
    <section className="card onboarding" aria-labelledby="onb-title" style={{ marginBottom: 24 }}>
      <h2 id="onb-title">Préparer votre compte de test</h2>
      <ol className="steps">
        <li className={st.funded ? 'done' : ''}>
          <div>
            <b>1. Des XLM de test</b>
            <p className="muted">Ils paient les frais du réseau. Gratuits sur le testnet (friendbot).</p>
          </div>
          {st.funded ? (
            <span className="chip chip-active"><IconCheck width={12} height={12} /> {formatAmount(BigInt(Math.round(Number(st.xlm) * 1e7)))} XLM</span>
          ) : (
            <button className="btn btn-small btn-primary" disabled={!!busy} onClick={() => act('fund', () => fundWithFriendbot(address), 'Compte financé en XLM de test')}>
              {busy === 'fund' && <Spinner />} Obtenir des XLM
            </button>
          )}
        </li>
        <li className={st.trustline ? 'done' : ''}>
          <div>
            <b>2. Accepter le jeton DUSD</b>
            <p className="muted">Une « ligne de confiance » autorise votre compte à détenir ce jeton de démonstration.</p>
          </div>
          {st.trustline ? (
            <span className="chip chip-active"><IconCheck width={12} height={12} /> Acceptée</span>
          ) : (
            <button className="btn btn-small btn-primary" disabled={!!busy || !st.funded} onClick={() => act('trust', () => addDusdTrustline(address), 'Ligne de confiance DUSD créée')}>
              {busy === 'trust' && <Spinner />} Accepter DUSD
            </button>
          )}
        </li>
        <li className={bal > 0n ? 'done' : ''}>
          <div>
            <b>3. Recevoir du DUSD</b>
            <p className="muted">
              Il n'y a pas de robinet automatique : un membre de l'équipe vous envoie du DUSD à la main. Donnez-lui votre
              adresse ; il lance, avec la clé de l'émetteur (jamais dans le dépôt) :
            </p>
            <code className="cmd">{cmd}</code>
            <div style={{ marginTop: 8 }}>
              <button
                className="btn btn-small"
                onClick={async () => {
                  await navigator.clipboard?.writeText(address)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                }}
              >
                {copied ? 'Adresse copiée' : 'Copier mon adresse'}
              </button>
            </div>
          </div>
          {bal > 0n && <span className="chip chip-active"><IconCheck width={12} height={12} /> {formatAmount(bal)} DUSD</span>}
        </li>
      </ol>
    </section>
  )
}
