import { useState } from 'react'
import { DEMO_ACCOUNTS } from '../contract/mock'
import { useI18n } from '../i18n'
import { describeError } from '../lib/errors'
import { shortAddress } from '../lib/format'
import { useWallet } from '../wallet/WalletContext'
import { Avatar, Dialog, Spinner } from './ui'
import { IconWallet } from './Icons'

export function WalletDialog({ onClose, simulated }: { onClose: () => void; simulated: boolean }) {
  const { session, connectWallet, connectDemo, connectLocal, connecting, disconnect } = useWallet()
  const { t } = useI18n()
  const [error, setError] = useState<string | null>(null)

  async function useRealWallet() {
    setError(null)
    try {
      await connectWallet()
      onClose()
    } catch (e) {
      const msg = describeError(e)
      // fermer la fenêtre du portefeuille n'est pas une erreur à afficher
      if (!/close|closed|cancel|annul/i.test(msg)) setError(msg)
    }
  }

  return (
    <Dialog title={t('wallet.title')} onClose={onClose}>
      <p className="muted">
        {t('wallet.lead')}
      </p>
      <button className="btn btn-ink btn-block" onClick={useRealWallet} disabled={connecting}>
        {connecting ? <Spinner /> : <IconWallet width={20} height={20} />}
        {session ? t('wallet.change') : t('wallet.choose')}
      </button>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {!simulated && (
        <div style={{ display: 'grid', gap: 8 }}>
          <h3>{t('wallet.no_ext')}</h3>
          <p className="warnbox" role="note">
            <b>{t('wallet.local.warn').split('. ')[0]}.</b> {t('wallet.local.warn').split('. ').slice(1).join('. ')}
          </p>
          <button
            className="btn btn-block"
            onClick={() => {
              connectLocal()
              onClose()
            }}
          >
            {t('wallet.local.button')}
          </button>
        </div>
      )}
      {simulated && (
        <>
          <div>
            <h3>{t('wallet.demo.title')}</h3>
            <p className="muted" style={{ fontSize: '0.9rem', marginTop: 4 }}>
              {t('wallet.demo.body')}
            </p>
          </div>
          <div className="accounts">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.address}
                className="account"
                onClick={() => {
                  connectDemo(a.address)
                  onClose()
                }}
              >
                <Avatar name={a.alias} seed={a.address} />
                <span style={{ minWidth: 0 }}>
                  <b style={{ overflowWrap: 'anywhere' }}>{a.alias}</b>
                  <br />
                  <small className="muted">{shortAddress(a.address)}</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {session && (
        <button
          className="btn btn-danger btn-small"
          onClick={async () => {
            await disconnect()
            onClose()
          }}
        >
          {t('wallet.disconnect')}
        </button>
      )}
      <button className="btn btn-small" onClick={onClose}>
        {t('common.close')}
      </button>
    </Dialog>
  )
}
