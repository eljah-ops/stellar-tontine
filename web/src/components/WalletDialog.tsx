import { useState } from 'react'
import { DEMO_ACCOUNTS } from '../contract/mock'
import { describeError } from '../lib/errors'
import { shortAddress } from '../lib/format'
import { useWallet } from '../wallet/WalletContext'
import { Avatar, Dialog, Spinner } from './ui'
import { IconWallet } from './Icons'

export function WalletDialog({ onClose, simulated }: { onClose: () => void; simulated: boolean }) {
  const { session, connectWallet, connectDemo, connecting, disconnect } = useWallet()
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
    <Dialog title="Se connecter" onClose={onClose}>
      <p className="muted">
        Votre portefeuille signe chaque action : l'application ne détient jamais vos clés.
      </p>
      <button className="btn btn-ink btn-block" onClick={useRealWallet} disabled={connecting}>
        {connecting ? <Spinner /> : <IconWallet width={20} height={20} />}
        {session ? 'Changer de portefeuille Stellar' : 'Choisir un portefeuille Stellar'}
      </button>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {simulated && (
        <>
          <div>
            <h3>Ou agir en tant que membre de démonstration</h3>
            <p className="muted" style={{ fontSize: '0.9rem', marginTop: 4 }}>
              Mode simulé : comptes fictifs, déjà approvisionnés. Changez de compte pour jouer chaque rôle.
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
          Se déconnecter
        </button>
      )}
      <button className="btn btn-small" onClick={onClose}>
        Fermer
      </button>
    </Dialog>
  )
}
