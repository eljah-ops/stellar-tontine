import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { EmptyState, ErrorState, Skeletons } from '../components/ui'
import { IconPlus } from '../components/Icons'
import { CONFIG } from '../config'
import { useContract } from '../contract'
import type { Circle } from '../contract/types'
import { useI18n } from '../i18n'
import { STATUS_CLASS, circleName, money, statusLabel } from '../lib/circle'
import { useToken } from '../lib/tokens'
import { useQuery } from '../lib/hooks'
import { useWallet } from '../wallet/WalletContext'

/** Cercle terminé et propre (XLM) présenté en exemple. */
const EXAMPLE_ID = 7

export function Home() {
  const { client } = useContract()
  const { session } = useWallet()
  const { t } = useI18n()
  const q = useQuery(() => client.listCircles(), [client])

  const [showAll, setShowAll] = useState(false)
  const all = q.data ?? []
  const mine = all.filter((c) => session && c.members.includes(session.address))
  const rest = all.filter((c) => !mine.includes(c))
  // Sur la chaîne, on masque à l'affichage (sans rien supprimer : impossible) les cercles de test :
  // jeton hors liste, annulés, terminés (sauf l'exemple).
  const known = (c: Circle) => client.tokens.some((tk) => tk.address === c.token)
  const isExample = (c: Circle) => c.id === EXAMPLE_ID && c.status === 'Completed' && c.token === CONFIG.nativeSac
  const curated = client.mode !== 'chain' || showAll
  const joinable = curated ? [] : rest.filter((c) => c.status === 'Open' && known(c)).sort((a, b) => b.id - a.id)
  const running = curated ? [] : rest.filter((c) => c.status === 'Active' && known(c)).sort((a, b) => b.id - a.id).slice(0, 6)
  const example = curated ? [] : rest.filter(isExample)
  const shown = new Set([...mine, ...joinable, ...running, ...example])
  const hidden = client.mode === 'chain' ? all.filter((c) => !shown.has(c)).length : 0
  const others = curated ? rest : []

  return (
    <>
      <section className="hero">
        <p className="eyebrow">{t('home.eyebrow')}</p>
        <h1>{t('home.title')}</h1>
        <p>{t('home.lead')}</p>
        <div className="hero-cta">
          {client.mode === 'chain' && (
            <Link to="/demo" className="btn btn-primary">
              {t('home.demo')}
            </Link>
          )}
          <Link to="/nouveau" className={client.mode === 'chain' ? 'btn' : 'btn btn-primary'}>
            <IconPlus width={20} height={20} />
            {t('home.create')}
          </Link>
          <Link to="/decouvrir" className="btn">
            {t('home.learn')}
          </Link>
        </div>
      </section>

      <section className="how" aria-labelledby="how-title">
        <h2 id="how-title">{t('home.how.title')}</h2>
        <ol className="how-list">
          {([1, 2, 3] as const).map((n) => (
            <li key={n}>
              <span className="how-n" aria-hidden="true">{n}</span>
              <div>
                <h3>{t(`home.how.${n}.t`)}</h3>
                <p>{t(`home.how.${n}.d`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="proof card" aria-labelledby="proof-title">
        <h2 id="proof-title">{t('home.proof.title')}</h2>
        <dl className="proof-grid">
          <div>
            <dt>{t('home.proof.circles')}</dt>
            <dd className="big num">{q.data ? q.data.length : '…'}</dd>
          </div>
          {client.mode === 'chain' && (
            <div>
              <dt>{t('home.proof.contract')}</dt>
              <dd>
                <a href={`${CONFIG.explorerContractUrl}${CONFIG.contractId}`} target="_blank" rel="noreferrer" className="mono">
                  {CONFIG.contractId.slice(0, 6)}…{CONFIG.contractId.slice(-6)}
                </a>
              </dd>
            </div>
          )}
        </dl>
        {client.mode === 'chain' && (
          <a href={`${CONFIG.explorerContractUrl}${CONFIG.contractId}`} target="_blank" rel="noreferrer">
            {t('home.proof.explorer')}
          </a>
        )}
        <Link to="/preuves">{t('shell.nav.proofs')} →</Link>
        <p className="muted">{t('home.proof.honest')}</p>
      </section>

      {q.loading && !q.data && <Skeletons />}
      {q.error != null && !q.data && <ErrorState error={q.error} onRetry={q.reload} />}
      {q.data && q.data.length === 0 && (
        <EmptyState
          title={t('home.empty.title')}
          action={
            <Link to="/nouveau" className="btn btn-primary">
              {t('home.empty.cta')}
            </Link>
          }
        >
          {t('home.empty.body')}
        </EmptyState>
      )}
      {q.data && q.data.length > 0 && (
        <>
          {mine.length > 0 && <Section title={t('home.mine')} circles={mine} />}
          <Section title={t('home.joinable')} circles={joinable} hint={!session ? t('home.hint.connect') : undefined} />
          <Section title={t('home.running')} circles={running} />
          <Section title={t('home.example')} circles={example} />
          <Section title={mine.length ? t('home.others') : t('home.all')} circles={others} hint={!session && !joinable.length ? t('home.hint.connect') : undefined} />
          {client.mode === 'chain' && (hidden > 0 || showAll) && (
            <div className="hidden-note">
              <button className="btn btn-small" onClick={() => setShowAll(!showAll)}>
                {showAll ? t('home.hide_tests') : t('home.show_all', { n: hidden })}
              </button>
              <p className="muted">{t('home.hidden_honest')}</p>
            </div>
          )}
        </>
      )}
    </>
  )
}

function Section({ title, circles, hint }: { title: string; circles: Circle[]; hint?: string }) {
  if (!circles.length) return null
  return (
    <section aria-label={title}>
      <div className="section-head">
        <h2>{title}</h2>
        {hint && <span className="muted" style={{ fontSize: '0.9rem' }}>{hint}</span>}
      </div>
      <div className="grid">
        {circles.map((c) => (
          <CircleCard key={c.id} c={c} />
        ))}
      </div>
    </section>
  )
}

function CircleCard({ c }: { c: Circle }) {
  const { t, tp } = useI18n()
  const token = useToken(c.token)
  const progress =
    c.status === 'Active'
      ? t('home.card.round', { a: c.round + 1, b: c.maxMembers })
      : c.status === 'Open'
        ? t('home.card.members_open', { a: c.members.length, b: c.maxMembers, w: tp('member', c.maxMembers).replace(/^\d+\s?/, '') })
        : t('home.card.members', { n: c.maxMembers })
  const filled = Array.from({ length: c.maxMembers }, (_, i) =>
    c.status === 'Open' ? i < c.members.length : c.status === 'Completed' ? true : c.status === 'Active' ? i < c.round : false,
  )
  return (
    <Link to={`/cercle/${c.id}`} className="card circle-card">
      <div style={{ width: 72 }}>
        <Ring seats={c.maxMembers} filled={filled} beneficiary={c.status === 'Active' ? c.round : undefined} center="" label={progress} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <h3>{circleName(c)}</h3>
          <span className={`chip ${STATUS_CLASS[c.status]}`}>{statusLabel(c.status)}</span>
        </div>
        <div className="meta">
          <span className="amount">{money(c.contribution, token)}</span>
          <span>{t('home.card.per_round')}</span>
          <span>· {progress}</span>
        </div>
      </div>
    </Link>
  )
}
