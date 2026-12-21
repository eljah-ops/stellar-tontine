import { useState } from 'react'
import { CONFIG } from '../config'
import { useContract } from '../contract'
import { useI18n } from '../i18n'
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
  const { t } = useI18n()
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const address = session?.address
  const dismissKey = `cercle.onb.${address}`
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(dismissKey) === '1')
  const status = useQuery(async () => (address ? fetchAccountStatus(address) : null), [address])
  const dusd = useQuery(async () => (address ? client.balanceOf(CONFIG.dusd.sacContractId, address) : 0n), [client, address])

  if (client.mode !== 'chain' || !address || session?.source === 'demo') return null
  if (status.loading && !status.data) return <div className="skeleton" style={{ height: 120, marginBottom: 16 }} aria-busy="true" />
  const st = status.data
  const bal = dusd.data ?? 0n
  const ready = !!st?.funded && st.trustline && bal > 0n
  if (ready || !st || (dismissed && st.funded)) return null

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
      <p className="eyebrow">{t('onb.step', { n: st.funded ? (st.trustline ? 3 : 2) : 1 })}</p>
      <h2 id="onb-title">{t('onb.title')}</h2>
      {st.funded && <p className="notice">{t('onb.optional')}</p>}
      <ol className="steps">
        <li className={st.funded ? 'done' : ''}>
          <div>
            <b>{t('onb.1.title')}</b>
            <p className="muted">{t('onb.1.body')}</p>
          </div>
          {st.funded ? (
            <span className="chip chip-active"><IconCheck width={12} height={12} /> {formatAmount(BigInt(Math.round(Number(st.xlm) * 1e7)))} XLM</span>
          ) : (
            <button className="btn btn-small btn-primary" disabled={!!busy} onClick={() => act('fund', () => fundWithFriendbot(address), t('onb.1.done'))}>
              {busy === 'fund' && <Spinner />} {t('onb.1.button')}
            </button>
          )}
        </li>
        <li className={st.trustline ? 'done' : ''}>
          <div>
            <b>{t('onb.2.title')}</b>
            <p className="muted">{t('onb.2.body')}</p>
          </div>
          {st.trustline ? (
            <span className="chip chip-active"><IconCheck width={12} height={12} /> {t('onb.2.accepted')}</span>
          ) : (
            <button className="btn btn-small btn-primary" disabled={!!busy || !st.funded} onClick={() => act('trust', () => addDusdTrustline(address), t('onb.2.done'))}>
              {busy === 'trust' && <Spinner />} {t('onb.2.button_label')}
            </button>
          )}
        </li>
        <li className={bal > 0n ? 'done' : ''}>
          <div>
            <b>{t('onb.3.title')}</b>
            <p className="muted">{t('onb.3.body')}</p>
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
                {copied ? t('onb.address_copied') : t('onb.copy_address')}
              </button>
            </div>
          </div>
          {bal > 0n && <span className="chip chip-active"><IconCheck width={12} height={12} /> {formatAmount(bal)} DUSD</span>}
        </li>
      </ol>
      {st.funded && (
        <button
          className="btn btn-small"
          onClick={() => {
            localStorage.setItem(dismissKey, '1')
            setDismissed(true)
          }}
        >
          {t('onb.dismiss')}
        </button>
      )}
    </section>
  )
}
