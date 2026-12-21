import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useContract } from '../contract'
import { useI18n } from '../i18n'
import { displayName } from '../lib/format'
import { useWallet } from '../wallet/WalletContext'
import { IconWallet, Logo } from './Icons'
import { WalletDialog } from './WalletDialog'
import { RatesEditor } from './Fcfa'
import { Onboarding } from './Onboarding'
import { SimPanel } from './SimPanel'

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

export function Shell() {
  const { client } = useContract()
  const { session } = useWallet()
  const { t, lang, setLang } = useI18n()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const online = useOnline()
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  const simulated = client.mode === 'mock'
  return (
    <div className="shell">
      <button className="skip" onClick={() => mainRef.current?.focus()}>
        {t('shell.skip')}
      </button>
      <header className="topbar">
        <Link to="/" className="brand" aria-label={t('app.home')}>
          <Logo />
          {t('app.name')}
        </Link>
        <div className="top-actions">
          <button
            className="btn btn-small btn-lang"
            onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}
            aria-label={t('lang.switch')}
            title={t('lang.switch')}
          >
            <span aria-hidden="true">{lang === 'fr' ? 'FR' : 'EN'}</span>
            <span className="muted" aria-hidden="true">/{lang === 'fr' ? 'EN' : 'FR'}</span>
          </button>
          {session ? (
            <button className="btn btn-small" onClick={() => setOpen(true)} aria-label={t('shell.account', { name: displayName(session.address) })}>
              <IconWallet width={18} height={18} />
              <span className="acct">{displayName(session.address)}</span>
            </button>
          ) : (
            <button className="btn btn-ink btn-small" onClick={() => setOpen(true)}>
              <IconWallet width={18} height={18} />
              {t('shell.connect')}
            </button>
          )}
        </div>
      </header>
      {!online && (
        <div className="simbar" role="status">
          {t('shell.offline')}
        </div>
      )}
      {simulated ? (
        <div className="simbar" role="note">
          <span aria-hidden="true">⚠</span>
          <span>
            <strong>{t('shell.sim.title')}</strong> {t('shell.sim.body')}
          </span>
        </div>
      ) : (
        <div className="testbar" role="note">
          <strong>{t('shell.test.title')}</strong> {t('shell.test.body')}
        </div>
      )}
      <main id="main" tabIndex={-1} ref={mainRef}>
        <Onboarding />
        <Outlet />
      </main>
      {simulated && <SimPanel />}
      <footer className="foot">
        <p>
          <Link to="/decouvrir">{t('shell.nav.learn')}</Link> · <Link to="/preuves">{t('shell.nav.proofs')}</Link>
        </p>
        <RatesEditor />
        <p>{t('shell.foot1')}</p>
        <p>{t('shell.foot2')}</p>
      </footer>
      {open && <WalletDialog simulated={simulated} onClose={() => setOpen(false)} key={session?.address ?? 'out'} />}
    </div>
  )
}
