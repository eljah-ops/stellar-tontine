import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { IconBack } from '../components/Icons'
import { useToast } from '../components/Toasts'
import { Fcfa } from '../components/Fcfa'
import { FeeNotice } from '../components/FeeNotice'
import { CONFIG } from '../config'
import { useFeeCheck } from '../lib/fees'
import { TokenHelp } from '../components/TokenHelp'
import { useContract } from '../contract'
import { useI18n } from '../i18n'
import { MAX_CONTRIBUTION } from '../contract/mock'
import { describeError } from '../lib/errors'
import { money } from '../lib/circle'
import { formatAmount, formatDuration, parseAmount } from '../lib/format'
import { useWallet } from '../wallet/WalletContext'
import { WalletDialog } from '../components/WalletDialog'

const PERIODS = [
  { v: 60, k: 'create.period.min' },
  { v: 86_400, k: 'create.period.day' },
  { v: 604_800, k: 'create.period.week' },
  { v: 1_209_600, k: 'create.period.2weeks' },
  { v: 2_592_000, k: 'create.period.month' },
] as const
const GRACES = [
  { v: 30, k: 'create.grace.30s' },
  { v: 3600, k: 'create.grace.1h' },
  { v: 86_400, k: 'create.grace.1d' },
  { v: 259_200, k: 'create.grace.3d' },
] as const

export function Create() {
  const { client } = useContract()
  const { session } = useWallet()
  const navigate = useNavigate()
  const toast = useToast()
  const { t } = useI18n()

  const [amountText, setAmountText] = useState('25')
  const [token, setToken] = useState((client.tokens.find((x) => x.recommended) ?? client.tokens[0]).address)
  const [members, setMembers] = useState(5)
  const [period, setPeriod] = useState(604_800)
  const [grace, setGrace] = useState(86_400)
  const [mult, setMult] = useState(1)
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [connect, setConnect] = useState(false)

  const contribution = parseAmount(amountText)
  const amountError =
    contribution === null
      ? t('create.amount.invalid')
      : contribution <= 0n
        ? t('create.amount.positive')
        : contribution > MAX_CONTRIBUTION
          ? t('create.amount.max', { max: formatAmount(MAX_CONTRIBUTION) })
          : null
  const tokenInfo = client.tokens.find((tk) => tk.address === token)!
  const maxMult = members - 1
  const safeMult = Math.max(1, Math.min(mult, maxMult))
  const pot = contribution && contribution > 0n ? contribution * BigInt(members) : 0n
  const guarantee = contribution && contribution > 0n ? contribution * BigInt(safeMult) : 0n

  const feeArg =
    session && contribution !== null && contribution > 0n && contribution <= MAX_CONTRIBUTION
      ? { creator: session.address, token, contribution, maxMembers: members, period, grace, guaranteeMult: safeMult, orderMode: 'Join' as const }
      : null
  const fee = useFeeCheck(client, 'create', session?.address, feeArg, token === CONFIG.nativeSac ? guarantee : 0n)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (amountError || contribution === null) return
    if (!session) {
      setConnect(true)
      return
    }
    if (fee?.short) return
    setBusy(true)
    try {
      const r = await client.createCircle({
        creator: session.address,
        token,
        contribution,
        maxMembers: members,
        period,
        grace,
        guaranteeMult: safeMult,
        orderMode: 'Join',
      })
      toast.success(`${t('create.done')}${r.simulated ? t('detail.tx.simulated') : ''}`, `tx ${r.hash.slice(0, 10)}…${r.hash.slice(-6)}`, r.explorerUrl)
      navigate(`/cercle/${r.value}`)
    } catch (err) {
      toast.failure(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Link to="/" className="back">
        <IconBack /> {t('common.back')}
      </Link>
      <h1 style={{ margin: '8px 0 24px' }}>{t('create.title')}</h1>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="amount">{t('create.amount.label')}</label>
          <div className="input-unit">
            <input
              id="amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              aria-invalid={touched && !!amountError}
              aria-describedby="amount-help amount-err"
            />
            <span>{tokenInfo.symbol}</span>
          </div>
          <span id="amount-help" className="hint">
            {t('create.amount.help')}
          </span>
          <span id="amount-err" className="err" role={touched && amountError ? 'alert' : undefined}>
            {touched && amountError}
          </span>
        </div>

        <fieldset className="field">
          <legend className="label">{t('create.token')}</legend>
          <div className="choices two">
            {client.tokens.map((tk) => (
              <label key={tk.address} className="choice">
                <input type="radio" name="token" checked={token === tk.address} onChange={() => setToken(tk.address)} />
                <div>
                  <b>{tk.symbol}</b>
                  <small>{tk.recommended ? t('create.token.recommended') : tk.isDemo ? t('create.token.demo') : t('create.token.usdc')}</small>
                </div>
              </label>
            ))}
          </div>
        </fieldset>
        <TokenHelp token={tokenInfo} />

        <div className="field">
          <span id="members-label" className="label" style={{ fontWeight: 600 }}>{t('create.members')}</span>
          <div className="stepper" role="group" aria-labelledby="members-label">
            <button type="button" aria-label={t('create.members.less')} disabled={members <= 3} onClick={() => setMembers((m) => m - 1)}>−</button>
            <output aria-live="polite">{members}</output>
            <button type="button" aria-label={t('create.members.more')} disabled={members >= 12} onClick={() => setMembers((m) => m + 1)}>+</button>
          </div>
          <span className="hint">{t('create.members.help')}</span>
        </div>

        <div className="field">
          <span id="mult-label" className="label" style={{ fontWeight: 600 }}>{t('create.guarantee')}</span>
          <div className="stepper" role="group" aria-labelledby="mult-label">
            <button type="button" aria-label={t('create.guarantee.less')} disabled={safeMult <= 1} onClick={() => setMult(safeMult - 1)}>−</button>
            <output aria-live="polite">{safeMult} ×</output>
            <button type="button" aria-label={t('create.guarantee.more')} disabled={safeMult >= maxMult} onClick={() => setMult(safeMult + 1)}>+</button>
          </div>
          <span className="hint">{t('create.guarantee.help', { n: safeMult })}</span>
        </div>

        <div className="field">
          <label htmlFor="period">{t('create.period')}</label>
          <select id="period" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {PERIODS.map((p) => (
              <option key={p.v} value={p.v}>
                {t(p.k)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="grace">{t('create.grace')}</label>
          <select id="grace" value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
            {GRACES.map((p) => (
              <option key={p.v} value={p.v}>{t(p.k)}</option>
            ))}
          </select>
          <span className="hint">{t('create.grace.help')}</span>
        </div>

        <p className="notice">{t('create.order')}</p>

        <div className="summary" aria-live="polite">
          <div className="row"><span>{t('create.sum.pot')}</span><span className="amount">{money(pot, tokenInfo)}<br /><Fcfa amount={pot} token={tokenInfo} /></span></div>
          <div className="row"><span>{t('create.sum.guarantee')}</span><span className="amount">{money(guarantee, tokenInfo)}</span></div>
          <div className="row"><span>{t('create.sum.duration')}</span><span className="amount">{formatDuration(period * members)}</span></div>
        </div>

        <FeeNotice check={fee} op="create" />
        <button className="btn btn-primary btn-block" type="submit" disabled={busy || !!fee?.short}>
          {busy && <Spinner />}
          {session ? t('create.submit') : t('create.submit.connect')}
        </button>
      </form>
      {connect && <WalletDialog simulated={client.mode === 'mock'} onClose={() => setConnect(false)} />}
    </>
  )
}
