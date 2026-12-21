import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { Avatar, ConfirmButton, ErrorState, Skeletons, Spinner } from '../components/ui'
import { IconBack, IconCheck, IconClock, IconShare } from '../components/Icons'
import { WalletDialog } from '../components/WalletDialog'
import { useContract } from '../contract'
import { type Circle, type Member, type RoundStatus, type TokenInfo } from '../contract/types'
import { ShareDialog, InviteCard } from '../components/Share'
import { useI18n } from '../i18n'
import { toContractError } from '../lib/errors'
import { STATUS_CLASS, circleName, statusLabel, guaranteeOf, money, potOf } from '../lib/circle'
import { displayName, formatDuration, formatRemaining, isDemoAlias, shortAddress } from '../lib/format'
import { useNow, useQuery } from '../lib/hooks'
import { FeeNotice } from '../components/FeeNotice'
import { CONFIG } from '../config'
import { useFeeCheck } from '../lib/fees'
import { Reminders } from '../components/Reminders'
import { Fcfa } from '../components/Fcfa'
import { ReliabilityBadge } from '../components/ReliabilityBadge'
import { closedRounds } from '../lib/reliability'
import { useToken } from '../lib/tokens'
import { useAction } from '../lib/useAction'
import { useWallet } from '../wallet/WalletContext'

interface Data {
  circle: Circle
  members: Member[]
  round: RoundStatus | null
}

export function Detail() {
  const { t } = useI18n()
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
        <IconBack /> {t('common.back')}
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
  const { t, tp } = useI18n()
  const [share, setShare] = useState(false)
  const { circle: c, members, round } = data
  const { session } = useWallet()
  const token = useToken(c.token)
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
    sub = t('detail.ring.paid', { n: c.round + 1 })
  } else if (c.status === 'Open') {
    filled = Array.from({ length: seats }, (_, i) => i < members.length)
    center = `${members.length}/${seats}`
    sub = tp('member', seats).replace(/^\d+\s?/, '')
  } else {
    filled = Array.from({ length: seats }, () => c.status === 'Completed')
    center = c.status === 'Completed' ? '✓' : '—'
    sub = statusLabel(c.status).toLowerCase()
  }
  const ringLabel = `${center} ${sub}`

  return (
    <article>
      {!session && c.status === 'Open' && <InviteCard circle={c} members={members} token={token} />}
      <header className="detail-head" style={{ marginTop: 8 }}>
        <div className="title-row">
          <h1>{circleName(c)}</h1>
          <span className={`chip ${STATUS_CLASS[c.status]}`}>{statusLabel(c.status)}</span>
          <button className="btn btn-small" onClick={() => setShare(true)}>
            <IconShare width={18} height={18} />
            {t('share.button')}
          </button>
        </div>
        <p className="muted">
          {t('detail.created_by', { name: displayName(c.creator) })} · {token.name}
          {token.isDemo && ` · ${t('detail.demo_token')}`}
        </p>
      </header>

      <div className="ring-wrap">
        <Ring seats={seats} filled={filled} beneficiary={beneficiaryIdx} center={center} sub={sub} label={ringLabel} />
        <div className="legend" aria-hidden="true">
          {c.status === 'Active' ? (
            <>
              <span><i style={{ background: 'var(--ink)' }} /> {t('detail.legend.paid')}</span>
              <span><i style={{ background: 'var(--paper-3)' }} /> {t('detail.legend.expected')}</span>
              <span><i style={{ background: 'var(--clay)' }} /> {t('detail.legend.beneficiary')}</span>
            </>
          ) : (
            <span><i style={{ background: 'var(--ink)' }} /> {t('detail.legend.seat')}</span>
          )}
        </div>
      </div>

      <dl className="facts">
        <Fact label={t('detail.fact.contribution')} value={money(c.contribution, token)} extra={<Fcfa amount={c.contribution} token={token} />} />
        <Fact label={t('detail.fact.pot')} value={money(potOf(c), token)} extra={<Fcfa amount={potOf(c)} token={token} />} />
        <Fact label={c.guaranteeMult === 0 ? t('detail.fact.guarantee') : t('detail.fact.guarantee_n', { n: c.guaranteeMult })} value={c.guaranteeMult === 0 ? t('detail.fact.none') : money(guaranteeOf(c), token)} />
        <Fact label={t('detail.fact.timing')} value={`${formatDuration(c.period)} / ${c.grace ? formatDuration(c.grace) : '—'}`} />
      </dl>

      {c.status === 'Active' && round && <RoundPanel circle={c} round={round} token={token} now={now} me={me} />}
      {c.status === 'Active' && round && <Reminders circle={c} round={round} token={token} now={now} me={me} />}
      {c.status === 'Open' && (
        <p className="notice" style={{ marginTop: 16 }}>
          {members.length < seats
            ? `${tp('missing', seats - members.length)} ${t('detail.open.missing_tail')}`
            : t('detail.open.full')}
        </p>
      )}

      <Actions circle={c} members={members} round={round} token={token} now={now} me={me} />

      <section style={{ marginTop: 32 }} aria-labelledby="members-title">
        <div className="section-head" style={{ marginTop: 0 }}>
          <h2 id="members-title">{t('detail.members')}</h2>
          <span className="muted num">{members.length} / {seats}</span>
        </div>
        <ul className="members">
          {members.map((m) => (
            <MemberRow key={m.address} m={m} circle={c} round={round} token={token} isMe={m.address === session?.address} />
          ))}
          {Array.from({ length: Math.max(0, seats - members.length) }, (_, i) => (
            <li key={`free-${i}`} className="member" style={{ borderStyle: 'dashed', opacity: 0.75 }}>
              <span className="avatar" style={{ background: 'var(--paper-3)', color: 'var(--ink-3)' }} aria-hidden="true">+</span>
              <span className="muted">{t('detail.free_seat')}</span>
              <span />
            </li>
          ))}
        </ul>
        {order.length > 0 && c.status !== 'Open' && (
          <p className="muted" style={{ fontSize: '0.9rem', marginTop: 12 }}>
            {t('detail.order_note')}
          </p>
        )}
      </section>
      {share && <ShareDialog circle={c} token={token} onClose={() => setShare(false)} />}
    </article>
  )
}

function Fact({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd className="amount">{value}</dd>
      {extra && <dd>{extra}</dd>}
    </div>
  )
}

function RoundPanel({ circle: c, round, token, now, me }: { circle: Circle; round: RoundStatus; token: TokenInfo; now: number; me?: Member }) {
  const { t } = useI18n()
  const paid = round.paid.filter((p) => p.paid).length
  const total = round.paid.length
  const inGrace = now >= round.deadline && now < round.graceEnd
  const closed = now >= round.graceEnd
  const rem = formatRemaining(inGrace || closed ? round.graceEnd : round.deadline, now)
  const iPaid = me ? round.paid.find((p) => p.address === me.address)?.paid : undefined
  return (
    <section className="card round" style={{ marginTop: 16 }} aria-labelledby="round-title">
      <h2 id="round-title">{t('detail.round', { a: c.round + 1, b: c.maxMembers })}</h2>
      <div className="round-grid">
        <div>
          <div className="muted" style={{ fontSize: '0.85rem', fontWeight: 600 }}>{t('detail.round.receives')}</div>
          <div className="big">{displayName(round.beneficiary)}</div>
          <div className="muted num">{t('detail.round.if_all', { amount: money(potOf(c), token) })}</div>
        </div>
        <div>
          <div className="muted" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
            {closed ? t('detail.round.window') : inGrace ? t('detail.round.grace_end') : t('detail.round.deadline')}
          </div>
          <div className="big" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconClock width={24} height={24} />
            {closed ? t('detail.round.closed') : rem.text}
          </div>
          <div className="muted">
            {closed ? t('detail.round.since', { t: rem.text }) : inGrace ? t('detail.round.grace_note') : t('detail.round.before')}
          </div>
        </div>
      </div>
      {c.deficit > 0n && <p className="alert">{t('detail.deficit', { amount: money(c.deficit, token) })}</p>}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <b>{t('detail.round.paid', { a: paid, b: total })}</b>
          {iPaid !== undefined && <span className={iPaid ? 'chip chip-active' : 'chip chip-clay'}>{iPaid ? t('detail.round.you_paid') : t('detail.round.you_pay')}</span>}
        </div>
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={paid} aria-label={t('detail.round.progress')}>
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
  const { t } = useI18n()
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
        {t('detail.insufficient', { need: money(amount, token), have: money(balance.data, token) })}
      </p>
    ) : null

  if (!session) {
    rest.push(
      <div key="connect" className="card" style={{ display: 'grid', gap: 12 }}>
        <p>{t('detail.connect_prompt')}</p>
        <button className="btn btn-ink btn-block" onClick={() => setConnect(true)}>
          {t('shell.connect')}
        </button>
      </div>,
    )
  } else {
    if (claimable > 0n) {
      rest.unshift(
        <div key="claim" className="card claim">
          <h2>{t('detail.claim.title')}</h2>
          <div className="big">{money(claimable, token)}</div>
          <p className="muted" style={{ color: 'var(--ink-2)' }}>
            {c.status === 'Active' || c.status === 'Completed'
              ? t('detail.claim.body_pot')
              : t('detail.claim.body_guarantee')}
          </p>
          <button className="btn btn-primary btn-block" disabled={busy} onClick={() => run('claim', t('detail.claim.done'), () => client.claim(c.id, who!))}>
            {pending === 'claim' && <Spinner />} {t('detail.claim.button', { amount: money(claimable, token) })}
          </button>
        </div>,
      )
    }
    if (c.status === 'Open') {
      if (!me && !full) {
        const g = guaranteeOf(c)
        primary.push(
          <JoinBlock key="join" circleId={c.id} who={who!} extraXlm={token.address === CONFIG.nativeSac ? g : 0n} busy={busy} need={need(g)} onJoin={() => run('join', t('detail.join.done'), () => client.join(c.id, who!))}>
            {pending === 'join' && <Spinner />} {t('detail.join')}{g > 0n ? t('detail.join.guarantee', { amount: money(g, token) }) : ''}
          </JoinBlock>,
        )
      }
      if (!me && full) rest.push(<p key="full" className="notice">{t('detail.full')}</p>)
      if (me && full) {
        primary.push(
          <button key="start" className="btn btn-primary btn-block" disabled={busy} onClick={() => run('start', t('detail.start.done'), () => client.start(c.id, who!))}>
            {pending === 'start' && <Spinner />} {t('detail.start')}
          </button>,
        )
      }
      if (me && who !== c.creator) {
        rest.push(
          <ConfirmButton key="leave" label={t('detail.leave')} confirmLabel={t('detail.leave.confirm')} disabled={busy} onConfirm={() => run('leave', t('detail.leave.done'), () => client.leave(c.id, who!))} />,
        )
      }
      if (who === c.creator) {
        rest.push(
          <ConfirmButton key="cancel" label={t('detail.cancel')} confirmLabel={t('detail.cancel.confirm')} disabled={busy} onConfirm={() => run('cancel', t('detail.cancel.done'), () => client.cancel(c.id, who!))} />,
        )
      }
    }
    if (c.status === 'Active' && round) {
      if (me && iPaid === false && windowOpen) {
        primary.push(
          <div key="pay" style={{ display: 'grid', gap: 8 }}>
            {need(c.contribution)}
            <button className="btn btn-primary btn-block" disabled={busy} onClick={() => run('pay', t('detail.pay.done'), () => client.contribute(c.id, who!))}>
              {pending === 'pay' && <Spinner />} {t('detail.pay', { amount: money(c.contribution, token) })}
            </button>
          </div>,
        )
      }
      if (me && iPaid === false && !windowOpen) {
        rest.push(<p key="late" className="alert" role="alert">{t('detail.late')}</p>)
      }
      if (canSettle) {
        primary.push(
          <div key="settle" style={{ display: 'grid', gap: 8 }}>
            <p className="muted" style={{ fontSize: '0.9rem' }}>
              {t('detail.settle.note')}
            </p>
            <button className="btn btn-ink btn-block" disabled={busy} onClick={() => run('settle', t('detail.settle.done'), () => client.settleRound(c.id))}>
              {pending === 'settle' && <Spinner />} {t('detail.settle', { n: c.round + 1 })}
            </button>
          </div>,
        )
      }
    }
  }

  if (!primary.length && !rest.length) return null
  return (
    <>
      {rest.length > 0 && <div className="actions" aria-label={t('detail.actions.other')}>{rest}</div>}
      {primary.length > 0 && <div className="actions dock" aria-label={t('detail.actions.main')}>{primary}</div>}
      {connect && <WalletDialog simulated={client.mode === 'mock'} onClose={() => setConnect(false)} />}
    </>
  )
}

function JoinBlock({ circleId, who, extraXlm, busy, need, onJoin, children }: { circleId: number; who: string; extraXlm: bigint; busy: boolean; need: React.ReactNode; onJoin: () => void; children: React.ReactNode }) {
  const { client } = useContract()
  const fee = useFeeCheck(client, 'join', who, { id: circleId, who }, extraXlm)
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {need}
      <FeeNotice check={fee} op="join" />
      <button className="btn btn-primary btn-block" disabled={busy || !!fee?.short} onClick={onJoin}>
        {children}
      </button>
    </div>
  )
}

function MemberRow({ m, circle: c, round, token, isMe }: { m: Member; circle: Circle; round: RoundStatus | null; token: TokenInfo; isMe: boolean }) {
  const { t } = useI18n()
  const name = displayName(m.address)
  const paid = round?.paid.find((p) => p.address === m.address)?.paid
  const isBeneficiary = round?.beneficiary === m.address
  return (
    <li className={`member${isMe ? ' me' : ''}`}>
      <Avatar name={name} seed={m.address} />
      <div className="who">
        <div className="name">
          <Link to={`/membre/${m.address}`}>{name}</Link>
          {isMe && <span className="muted"> {t('detail.you')}</span>}
          {m.address === c.creator && <span className="muted"> · {t('detail.creator')}</span>}
        </div>
        {isDemoAlias(m.address) && <div className="addr">{shortAddress(m.address)}</div>}
        <div className="badges">
          {isBeneficiary && <span className="chip chip-clay">{t('detail.badge.beneficiary')}</span>}
          {paid === true && <span className="chip chip-active"><IconCheck width={12} height={12} /> {t('detail.badge.paid')}</span>}
          {paid === false && <span className="chip">{t('detail.badge.waiting')}</span>}
          <ReliabilityBadge rounds={closedRounds(c)} defaults={m.defaults} />
          {m.guaranteeBalance > 0n && <span className="chip">{t('detail.badge.guarantee', { amount: money(m.guaranteeBalance, token) })}</span>}
        </div>
      </div>
      <div className="pos" aria-label={m.position !== null ? t('detail.badge.position', { n: m.position + 1 }) : undefined}>
        {m.position !== null ? m.position + 1 : ''}
      </div>
    </li>
  )
}
