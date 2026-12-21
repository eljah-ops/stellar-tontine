import { Link } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { EmptyState, ErrorState, Skeletons } from '../components/ui'
import { IconPlus } from '../components/Icons'
import { useContract } from '../contract'
import type { Circle } from '../contract/types'
import { STATUS_CLASS, STATUS_LABEL, circleName, money, tokenOf } from '../lib/circle'
import { plural } from '../lib/format'
import { useQuery } from '../lib/hooks'
import { useWallet } from '../wallet/WalletContext'

export function Home() {
  const { client } = useContract()
  const { session } = useWallet()
  const q = useQuery(() => client.listCircles(), [client])

  const mine = (q.data ?? []).filter((c) => session && c.members.includes(session.address))
  const others = (q.data ?? []).filter((c) => !mine.includes(c))

  return (
    <>
      <section className="hero">
        <p className="eyebrow">Épargne rotative</p>
        <h1>La tontine sans trésorier.</h1>
        <p>
          Chaque membre cotise, un seul reçoit la cagnotte à son tour. Les règles, la caution et les défauts
          vivent dans un contrat public : personne ne tient l'argent à votre place.
        </p>
        <div>
          <Link to="/nouveau" className="btn btn-primary">
            <IconPlus width={20} height={20} />
            Créer un cercle
          </Link>
        </div>
      </section>

      {q.loading && !q.data && <Skeletons />}
      {q.error != null && !q.data && <ErrorState error={q.error} onRetry={q.reload} />}
      {q.data && q.data.length === 0 && (
        <EmptyState
          title="Aucun cercle pour l'instant"
          action={
            <Link to="/nouveau" className="btn btn-primary">
              Créer le premier cercle
            </Link>
          }
        >
          Réunissez 3 à 12 personnes de confiance, fixez la cotisation et la caution : le cercle démarre
          quand il est plein.
        </EmptyState>
      )}
      {q.data && q.data.length > 0 && (
        <>
          {mine.length > 0 && <Section title="Mes cercles" circles={mine} />}
          <Section title={mine.length ? 'Autres cercles' : 'Tous les cercles'} circles={others} hint={!session ? 'Connectez-vous pour voir vos cercles en premier.' : undefined} />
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
  const { client } = useContract()
  const token = tokenOf(client.tokens, c.token)
  const progress =
    c.status === 'Active'
      ? `Tour ${c.round + 1} sur ${c.maxMembers}`
      : c.status === 'Open'
        ? `${c.members.length} sur ${c.maxMembers} ${plural(c.members.length, 'membre', 'membres')}`
        : `${c.maxMembers} membres`
  const filled = Array.from({ length: c.maxMembers }, (_, i) =>
    c.status === 'Open' ? i < c.members.length : c.status === 'Completed' ? true : c.status === 'Active' ? i < c.round : false,
  )
  return (
    <Link to={`/cercle/${c.id}`} className="card circle-card">
      <div style={{ width: 72 }}>
        <Ring
          seats={c.maxMembers}
          filled={filled}
          beneficiary={c.status === 'Active' ? c.round : undefined}
          center=""
          label={progress}
        />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <h3>{circleName(c)}</h3>
          <span className={`chip ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
        </div>
        <div className="meta">
          <span className="amount">{money(c.contribution, token)}</span>
          <span>par tour</span>
          <span>· {progress}</span>
        </div>
      </div>
    </Link>
  )
}
