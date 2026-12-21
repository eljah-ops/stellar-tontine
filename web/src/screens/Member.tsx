import { Link, useParams } from 'react-router-dom'
import { Avatar, EmptyState, ErrorState, Skeletons } from '../components/ui'
import { IconBack } from '../components/Icons'
import { useContract } from '../contract'
import { useI18n } from '../i18n'
import { STATUS_CLASS, circleName, statusLabel } from '../lib/circle'
import { displayName, shortAddress } from '../lib/format'
import { useQuery } from '../lib/hooks'
import { loadProfile, onTimeRate } from '../lib/reliability'
import { ReliabilityBadge } from '../components/ReliabilityBadge'

/** Profil public d'une adresse : cercles rejoints, tours clôturés, défauts. Lecture seule, rien n'est stocké. */
export function Member() {
  const { address = '' } = useParams()
  const { client } = useContract()
  const { t, tp } = useI18n()
  const q = useQuery(() => loadProfile(client, address), [client, address])
  const p = q.data
  const rate = p ? onTimeRate(p.rounds, p.defaults) : null
  return (
    <>
      <Link to="/" className="back">
        <IconBack /> {t('common.back')}
      </Link>
      <header className="profile-head">
        <Avatar name={displayName(address)} seed={address} />
        <div>
          <h1>{displayName(address)}</h1>
          <p className="muted mono wrap">{address}</p>
        </div>
      </header>
      {q.loading && !p && <Skeletons n={2} />}
      {q.error != null && !p && <ErrorState error={q.error} onRetry={q.reload} />}
      {p && p.standings.length === 0 && <EmptyState title={t('profile.none')}>{t('profile.none.d')}</EmptyState>}
      {p && p.standings.length > 0 && (
        <>
          <dl className="facts">
            <div className="fact"><dt>{t('profile.circles')}</dt><dd className="amount">{p.standings.length}</dd></div>
            <div className="fact"><dt>{t('profile.rounds')}</dt><dd className="amount">{p.rounds}</dd></div>
            <div className="fact"><dt>{t('profile.defaults')}</dt><dd className="amount">{p.defaults}</dd></div>
            <div className="fact"><dt>{t('profile.rate')}</dt><dd className="amount">{rate === null ? '—' : `${rate} %`}</dd></div>
          </dl>
          <p style={{ marginTop: 16 }}><ReliabilityBadge rounds={p.rounds} defaults={p.defaults} /></p>
          <p className="muted">{t('profile.note')}</p>
          <ul className="proof-list">
            {p.standings.map((s) => (
              <li key={s.circle.id} className="stand">
                <div className="who">
                  <div className="name"><Link to={`/cercle/${s.circle.id}`}>{circleName(s.circle)}</Link></div>
                  <div className="badges">
                    <span className={`chip ${STATUS_CLASS[s.circle.status]}`}>{statusLabel(s.circle.status)}</span>
                    <ReliabilityBadge rounds={s.rounds} defaults={s.defaults} />
                    <span className="chip">{tp('round', s.rounds)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="muted">{shortAddress(address)}</p>
    </>
  )
}
