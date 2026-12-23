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

/** Cercles conservés en exemple : les preuves du dossier de soumission y renvoient (n°7 : XLM, n°22 : USDC). */
const EXAMPLE_IDS = [7, 22]
/** Tout cercle d'id inférieur ou égal est un cercle de test, masqué à l'affichage. */
const LAST_TEST_ID = 24

export function Home() {
  const { client } = useContract()
  const { session } = useWallet()
  const { t } = useI18n()
  const q = useQuery(() => client.listCircles(), [client])

  const all = q.data ?? []
  const mine = all.filter((c) => session && c.members.includes(session.address))
  const rest = all.filter((c) => !mine.includes(c))
  // Sur la chaîne, on masque à l'affichage (sans rien supprimer : impossible) tous les cercles de test,
  // c'est-à-dire tous ceux créés jusqu'au n°24, sauf les deux exemples terminés. Les vôtres restent visibles.
  const known = (c: Circle) => client.tokens.some((tk) => tk.address === c.token)
  const isExample = (c: Circle) => EXAMPLE_IDS.includes(c.id) && c.status === 'Completed'
  const fresh = (c: Circle) => c.id > LAST_TEST_ID
  const curated = client.mode !== 'chain'
  const joinable = curated ? [] : rest.filter((c) => c.status === 'Open' && known(c) && fresh(c)).sort((a, b) => b.id - a.id)
  const running = curated ? [] : rest.filter((c) => c.status === 'Active' && known(c) && fresh(c)).sort((a, b) => b.id - a.id).slice(0, 6)
  const example = curated ? [] : rest.filter(isExample)
  // Seuls les cercles de test sont masqués : tout cercle plus récent (terminé, annulé, jeton hors liste) reste visible.
  const isHidden = (c: Circle) => !curated && !fresh(c) && !isExample(c)
  const hidden = rest.filter(isHidden).length
  const listed = new Set([...joinable, ...running, ...example])
  const others = rest.filter((c) => !listed.has(c) && !isHidden(c))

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
          <Section title={mine.length || !curated ? t('home.others') : t('home.all')} circles={others} hint={!session && !joinable.length ? t('home.hint.connect') : undefined} />
          {client.mode === 'chain' && hidden > 0 && (
            <div className="hidden-note">
              <p className="muted">{t('home.hidden_honest', { n: hidden })}</p>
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
