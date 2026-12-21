import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useContract } from '../contract'
import { displayName } from '../lib/format'
import { useWallet } from '../wallet/WalletContext'
import { IconWallet, Logo } from './Icons'
import { WalletDialog } from './WalletDialog'
import { Onboarding } from './Onboarding'
import { SimPanel } from './SimPanel'

export function Shell() {
  const { client } = useContract()
  const { session } = useWallet()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  const simulated = client.mode === 'mock'
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Cercle — accueil">
          <Logo />
          Cercle
        </Link>
        {session ? (
          <button className="btn btn-small" onClick={() => setOpen(true)} aria-label={`Compte connecté : ${displayName(session.address)}. Changer ou se déconnecter`}>
            <IconWallet width={18} height={18} />
            <span style={{ maxWidth: '12ch', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {displayName(session.address)}
            </span>
          </button>
        ) : (
          <button className="btn btn-ink btn-small" onClick={() => setOpen(true)}>
            <IconWallet width={18} height={18} />
            Connexion
          </button>
        )}
      </header>
      {simulated && (
        <div className="simbar" role="note">
          <span aria-hidden="true">⚠</span>
          <span>
            <strong>Mode simulé.</strong> Le contrat n'est pas encore branché : aucune transaction réelle, les
            données sont en mémoire et disparaissent au rechargement.
          </span>
        </div>
      )}
      {!simulated && (
        <div className="testbar" role="note">
          <strong>Testnet Stellar.</strong> Transactions réelles sur un réseau de test : jetons sans valeur, contrat non audité.
          Chaque action affiche son hash et un lien vers l'explorateur.
        </div>
      )}
      <main>
        <Onboarding />
        <Outlet />
      </main>
      {simulated && <SimPanel />}
      <footer className="foot">
        <p>Projet de hackathon, non audité, réseau de test uniquement. Ne déposez jamais de fonds réels.</p>
        <p>
          Le contrat réduit le risque de défaut, il ne l'élimine pas : un membre déjà servi peut cesser de
          cotiser au-delà de sa caution.
        </p>
      </footer>
      {open && (
        <WalletDialog
          simulated={simulated}
          onClose={() => setOpen(false)}
          key={session?.address ?? 'out'}
        />
      )}
    </div>
  )
}
