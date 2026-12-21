import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { Avatar, ConfirmButton, ErrorState, Skeletons, Spinner } from '../components/ui'
import { IconBack, IconCheck, IconClock } from '../components/Icons'
import { WalletDialog } from '../components/WalletDialog'
import { useContract } from '../contract'
import { type Circle, type Member, type RoundStatus, type TokenInfo } from '../contract/types'
import { toContractError } from '../lib/errors'
import { STATUS_CLASS, STATUS_LABEL, circleName, guaranteeOf, money, potOf, tokenOf } from '../lib/circle'
import { displayName, formatDuration, formatRemaining, isDemoAlias, plural, shortAddress } from '../lib/format'
import { useNow, useQuery } from '../lib/hooks'
import { useAction } from '../lib/useAction'
import { useWallet } from '../wallet/WalletContext'

interface Data {
  circle: Circle
  members: Member[]
  round: RoundStatus | null
}

export function Detail() {
  const { id: idParam } = useParams()
  const id = Number(idParam)
  const { client } = useContract()
  const q = useQuery<Data>(async () => {
    const circle = await client.getCircle(id)
    const [members, round] = await Promise.all([
      client.getMembers(id),
      circle.status === 'Active' ? client.getRoundStatus(id) : Promise.resolve(null),
    ])
    return { circle, members, round }
  }, [client, id])

  return (
    <>
      <Link to="/" className="back">
        <IconBack /> Cercles
      </Link>
      {q.loading && !q.data && (
        <div style={{ display: 'grid', gap: 16, marginTop: 16 }}>
          <div className="skeleton" style={{ height: 40, width: '60%' }} />
          <div className="skeleton" style={{ height: 240 }} />
          <Skeletons n={2} />
        </div>
      )}
      {q.error != null && !q.data && (
        <ErrorState
          error={q.error}
          onRetry={toContractError(q.error).code === 'CircleNotFound' ? undefined : q.reload}
        />
      )}
      {q.data && <View data={q.data} />}
    </>
  )
}

function View({ data }: { data: Data }) {
  const { circle: c, members, round } = data
  const { client } = useContract()
  const { session } = useWallet()
  const token = tokenOf(client.tokens, c.token)
  const now = useNow()
  const me = session ? members.find((m) => m.address === session.address) : undefined

  const seats = c.maxMembers
  const order = round ? round.paid.map((p) => p.address) : members.filter((m) => m.position !== null).sort((a, b) => a.position! - b.position!).map((m) => m.address)
  const beneficiaryIdx = round ? round.paid.findIndex((p) => p.address === round.beneficiary) : undefined
  let filled: boolean[]
  let center: string
  let sub: string
  if (c.status === 'Active' && round) {
    filled = round.paid.map((p) => p.paid)
    const n = round.paid.filter((p) => p.paid).length
    center = `${n}/${seats}`
    sub = `ont payé · tour ${c.round + 1}`
  } else if (c.status === 'Open') {
    filled = Array.from({ length: seats }, (_, i) => i < members.length)
    center = `${members.length}/${seats}`
    sub = plural(members.length, 'membre', 'membres')
  } else {
    filled = Array.from({ length: seats }, () => c.status === 'Completed')
    center = c.status === 'Completed' ? '✓' : '—'
    sub = STATUS_LABEL[c.status].toLowerCase()
  }
  const ringLabel = `${center} ${sub}`

  return (
    <article>
      <header className="detail-head" style={{ marginTop: 8 }}>
        <div className="title-row">
          <h1>{circleName(c)}</h1>
          <span className={`chip ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
        </div>
        <p className="muted">
          Créé par <b>{displayName(c.creator)}</b> · {token.name}
          {token.isDemo && ' · jeton de démonstration'}
        </p>
      </header>

      <div className="ring-wrap">
        <Ring seats={seats} filled={filled} beneficiary={beneficiaryIdx} center={center} sub={sub} label={ringLabel} />
        <div className="legend" aria-hidden="true">
          {c.status === 'Active' ? (
            <>
              <span><i style={{ background: 'var(--ink)' }} /> a payé</span>
              <span><i style={{ background: 'var(--paper-3)' }} /> attendu</span>
              <span><i style={{ background: 'var(--clay)' }} /> reçoit la cagnotte</span>
            </>
          ) : (
            <span><i style={{ background: 'var(--ink)' }} /> place prise</span>
          )}
        </div>
      </div>

      <dl className="facts">
        <Fact label="Cotisation" value={money(c.contribution, token)} />
        <Fact label="Cagnotte" value={money(potOf(c), token)} />
        <Fact label={c.guaranteeMult === 0 ? 'Caution' : `Caution (${c.guaranteeMult} ×)`} value={c.guaranteeMult === 0 ? 'Aucune' : money(guaranteeOf(c), token)} />
        <Fact label="Tour / grâce" value={`${formatDuration(c.period)} / ${c.grace ? formatDuration(c.grace) : '—'}`} />
      </dl>

      {c.status === 'Active' && round && <RoundPanel circle={c} round={round} token={token} now={now} me={me} />}
      {c.status === 'Open' && (
        <p className="notice" style={{ marginTop: 16 }}>
          {members.length < seats
            ? `Il manque ${seats - members.length} ${plural(seats - members.length, 'membre', 'membres')} pour démarrer. Partagez cette page pour inviter les autres.`
            : 'Le cercle est complet : n\'importe quel membre peut le démarrer. L\'ordre des bénéficiaires sera alors figé.'}
        </p>
      )}

      <Actions circle={c} members={members} round={round} token={token} now={now} me={me} />

      <section style={{ marginTop: 32 }} aria-labelledby="members-title">
        <div className="section-head" style={{ marginTop: 0 }}>
          <h2 id="members-title">Membres</h2>
          <span className="muted num">{members.length} / {seats}</span>
        </div>
        <ul className="members">
          {members.map((m) => (
            <MemberRow key={m.address} m={m} circle={c} round={round} token={token} isMe={m.address === session?.address} />
          ))}
          {Array.from({ length: Math.max(0, seats - members.length) }, (_, i) => (
            <li key={`free-${i}`} className="member" style={{ borderStyle: 'dashed', opacity: 0.75 }}>
              <span className="avatar" style={{ background: 'var(--paper-3)', color: 'var(--ink-3)' }} aria-hidden="true">+</span>
              <span className="muted">Place libre</span>
              <span />
            </li>
          ))}
        </ul>
        {order.length > 0 && c.status !== 'Open' && (
          <p className="muted" style={{ fontSize: '0.9rem', marginTop: 12 }}>
            Le chiffre à droite indique l'ordre de réception de la cagnotte.
          </p>
        )}
      </section>
    </article>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd className="amount">{value}</dd>
    </div>
  )
}

function RoundPanel({ circle: c, round, token, now, me }: { circle: Circle; round: RoundStatus; token: TokenInfo; now: number; me?: Member }) {
  const paid = round.paid.filter((p) => p.paid).length
  const total = round.paid.length
  const inGrace = now >= round.deadline && now < round.graceEnd
  const closed = now >= round.graceEnd
  const rem = formatRemaining(inGrace || closed ? round.graceEnd : round.deadline, now)
  const iPaid = me ? round.paid.find((p) => p.address === me.address)?.paid : undefined
  return (
    <section className="card round" style={{ marginTop: 16 }} aria-labelledby="round-title">
      <h2 id="round-title">Tour {c.round + 1} sur {c.maxMembers}</h2>
      <div className="round-grid">
        <div>
          <div className="muted" style={{ fontSize: '0.85rem', fontWeight: 600 }}>REÇOIT LA CAGNOTTE</div>
          <div className="big">{displayName(round.beneficiary)}</div>
          <div className="muted num">{money(potOf(c), token)} si tout le monde paie</div>
        </div>
        <div>
          <div className="muted" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
            {closed ? 'FENÊTRE DE PAIEMENT' : inGrace ? 'FIN DU DÉLAI DE GRÂCE' : 'ÉCHÉANCE'}
          </div>
          <div className="big" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconClock width={24} height={24} />
            {closed ? 'Fermée' : rem.text}
          </div>
          <div className="muted">
            {closed ? `depuis ${rem.text}` : inGrace ? 'Échéance passée : paiement encore possible' : 'avant l\'échéance'}
          </div>
        </div>
      </div>
      {c.deficit > 0n && <p className="alert">Manque cumulé non couvert par les cautions : {money(c.deficit, token)}.</p>}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <b>{paid} sur {total} ont payé</b>
          {iPaid !== undefined && <span className={iPaid ? 'chip chip-active' : 'chip chip-clay'}>{iPaid ? 'Vous avez payé' : 'À vous de payer'}</span>}
        </div>
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={paid} aria-label="Cotisations reçues">
          <i style={{ transform: `scaleX(${total ? paid / total : 0})`, width: '100%' }} />
        </div>
      </div>
    </section>
  )
}

function Actions({
  circle: c, members, round, token, now, me,
}: { circle: Circle; members: Member[]; round: RoundStatus | null; token: TokenInfo; now: number; me?: Member }) {
  const { client } = useContract()
  const { session } = useWallet()
  const { pending, run } = useAction()
  const [connect, setConnect] = useState(false)
  const balance = useQuery(
    async () => (session ? client.balanceOf(c.token, session.address) : 0n),
    [client, c.token, session?.address],
  )

  const who = session?.address
  const claimable = me?.claimable ?? 0n
  const full = members.length >= c.maxMembers
  const canSettle = !!round && (round.paid.every((p) => p.paid) || now >= round.graceEnd)
  const iPaid = round && who ? round.paid.find((p) => p.address === who)?.paid : undefined
  const windowOpen = !!round && now < round.graceEnd

  const primary: React.ReactNode[] = []
  const rest: React.ReactNode[] = []
  const busy = pending !== null

  const need = (amount: bigint) =>
    balance.data !== undefined && balance.data < amount ? (
      <p className="alert" role="alert">
        Solde insuffisant : il vous faut {money(amount, token)}, vous avez {money(balance.data, token)}.
      </p>
    ) : null

  if (!session) {
    rest.push(
      <div key="connect" className="card" style={{ display: 'grid', gap: 12 }}>
        <p>Connectez un portefeuille pour rejoindre, cotiser ou retirer.</p>
        <button className="btn btn-ink btn-block" onClick={() => setConnect(true)}>
          Connexion
        </button>
      </div>,
    )
  } else {
    if (claimable > 0n) {
      rest.unshift(
        <div key="claim" className="card claim">
          <h2>À retirer</h2>
          <div className="big">{money(claimable, token)}</div>
          <p className="muted" style={{ color: 'var(--ink-2)' }}>
            {c.status === 'Active' || c.status === 'Completed'
              ? 'Cagnotte reçue et/ou caution rendue. Le retrait envoie les fonds vers votre portefeuille.'
              : 'Votre caution vous est rendue.'}
          </p>
          <button className="btn btn-primary btn-block" disabled={busy} onClick={() => run('claim', 'Retrait effectué', () => client.claim(c.id, who!))}>
            {pending === 'claim' && <Spinner />} Retirer {money(claimable, token)}
          </button>
        </div>,
      )
    }
    if (c.status === 'Open') {
      if (!me && !full) {
        const g = guaranteeOf(c)
        primary.push(
          <div key="join" style={{ display: 'grid', gap: 8 }}>
            {need(g)}
            <button className="btn btn-primary btn-block" disabled={busy} onClick={() => run('join', 'Vous avez rejoint le cercle', () => client.join(c.id, who!))}>
              {pending === 'join' && <Spinner />} Rejoindre{g > 0n ? ` · caution ${money(g, token)}` : ''}
            </button>
          </div>,
        )
      }
      if (!me && full) rest.push(<p key="full" className="notice">Ce cercle est complet.</p>)
      if (me && full) {
        primary.push(
          <button key="start" className="btn btn-primary btn-block" disabled={busy} onClick={() => run('start', 'Cercle démarré', () => client.start(c.id, who!))}>
            {pending === 'start' && <Spinner />} Démarrer le cercle
          </button>,
        )
      }
      if (me && who !== c.creator) {
        rest.push(
          <ConfirmButton key="leave" label="Quitter le cercle" confirmLabel="Confirmer : je quitte" disabled={busy} onConfirm={() => run('leave', 'Vous avez quitté le cercle', () => client.leave(c.id, who!))} />,
        )
      }
      if (who === c.creator) {
        rest.push(
          <ConfirmButton key="cancel" label="Annuler le cercle" confirmLabel="Confirmer l'annulation" disabled={busy} onConfirm={() => run('cancel', 'Cercle annulé', () => client.cancel(c.id, who!))} />,
        )
      }
    }
    if (c.status === 'Active' && round) {
      if (me && iPaid === false && windowOpen) {
        primary.push(
          <div key="pay" style={{ display: 'grid', gap: 8 }}>
            {need(c.contribution)}
            <button className="btn btn-primary btn-block" disabled={busy} onClick={() => run('pay', 'Cotisation versée', () => client.contribute(c.id, who!))}>
              {pending === 'pay' && <Spinner />} Cotiser {money(c.contribution, token)}
            </button>
          </div>,
        )
      }
      if (me && iPaid === false && !windowOpen) {
        rest.push(<p key="late" className="alert" role="alert">Vous n'avez pas payé et la fenêtre est fermée : un défaut sera enregistré à la clôture du tour.</p>)
      }
      if (canSettle) {
        primary.push(
          <div key="settle" style={{ display: 'grid', gap: 8 }}>
            <p className="muted" style={{ fontSize: '0.9rem' }}>
              Tout le monde peut clôturer le tour : les défauts sont constatés et la cagnotte attribuée.
            </p>
            <button className="btn btn-ink btn-block" disabled={busy} onClick={() => run('settle', 'Tour clôturé', () => client.settleRound(c.id))}>
              {pending === 'settle' && <Spinner />} Clôturer le tour {c.round + 1}
            </button>
          </div>,
        )
      }
    }
  }

  if (!primary.length && !rest.length) return null
  return (
    <>
      {rest.length > 0 && <div className="actions" aria-label="Autres actions">{rest}</div>}
      {primary.length > 0 && <div className="actions dock" aria-label="Action principale">{primary}</div>}
      {connect && <WalletDialog simulated={client.mode === 'mock'} onClose={() => setConnect(false)} />}
    </>
  )
}

function MemberRow({ m, circle: c, round, token, isMe }: { m: Member; circle: Circle; round: RoundStatus | null; token: TokenInfo; isMe: boolean }) {
  const name = displayName(m.address)
  const paid = round?.paid.find((p) => p.address === m.address)?.paid
  const isBeneficiary = round?.beneficiary === m.address
  return (
    <li className={`member${isMe ? ' me' : ''}`}>
      <Avatar name={name} seed={m.address} />
      <div className="who">
        <div className="name">
          {name}
          {isMe && <span className="muted"> (vous)</span>}
          {m.address === c.creator && <span className="muted"> · créateur</span>}
        </div>
        {isDemoAlias(m.address) && <div className="addr">{shortAddress(m.address)}</div>}
        <div className="badges">
          {isBeneficiary && <span className="chip chip-clay">Reçoit la cagnotte</span>}
          {paid === true && <span className="chip chip-active"><IconCheck width={12} height={12} /> A payé</span>}
          {paid === false && <span className="chip">En attente</span>}
          <span className={`chip ${m.defaults > 0 ? 'chip-warn' : ''}`} title="Nombre de tours non payés à temps, public et définitif">
            {m.defaults} {plural(m.defaults, 'défaut', 'défauts')}
          </span>
          {m.guaranteeBalance > 0n && <span className="chip">Caution {money(m.guaranteeBalance, token)}</span>}
        </div>
      </div>
      <div className="pos" aria-label={m.position !== null ? `Reçoit au tour ${m.position + 1}` : undefined}>
        {m.position !== null ? m.position + 1 : ''}
      </div>
    </li>
  )
}
