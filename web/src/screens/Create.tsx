import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { IconBack } from '../components/Icons'
import { useToast } from '../components/Toasts'
import { useContract } from '../contract'
import type { OrderMode } from '../contract/types'
import { describeError } from '../lib/errors'
import { formatAmount, formatDuration, parseAmount } from '../lib/format'
import { useWallet } from '../wallet/WalletContext'
import { WalletDialog } from '../components/WalletDialog'

const PERIODS = [
  { v: 60, label: '1 minute', note: 'démo rapide' },
  { v: 86_400, label: '1 jour' },
  { v: 604_800, label: '1 semaine' },
  { v: 1_209_600, label: '2 semaines' },
  { v: 2_592_000, label: '30 jours' },
]
const GRACES = [
  { v: 0, label: 'Aucun' },
  { v: 3600, label: '1 heure' },
  { v: 86_400, label: '1 jour' },
  { v: 259_200, label: '3 jours' },
]

export function Create() {
  const { client } = useContract()
  const { session } = useWallet()
  const navigate = useNavigate()
  const toast = useToast()

  const [amountText, setAmountText] = useState('25')
  const [token, setToken] = useState(client.tokens[0].address)
  const [members, setMembers] = useState(5)
  const [period, setPeriod] = useState(604_800)
  const [grace, setGrace] = useState(86_400)
  const [mult, setMult] = useState(1)
  const [order, setOrder] = useState<OrderMode>('Join')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [connect, setConnect] = useState(false)

  const contribution = parseAmount(amountText)
  const amountError =
    contribution === null
      ? 'Entrez un montant valide, par exemple 25 ou 12,5 (7 décimales au maximum).'
      : contribution <= 0n
        ? 'Le montant doit être supérieur à zéro.'
        : null
  const tokenInfo = client.tokens.find((t) => t.address === token)!
  const maxMult = members - 1
  const safeMult = Math.min(mult, maxMult)
  const pot = contribution && contribution > 0n ? contribution * BigInt(members) : 0n
  const guarantee = contribution && contribution > 0n ? contribution * BigInt(safeMult) : 0n

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (amountError || contribution === null) return
    if (!session) {
      setConnect(true)
      return
    }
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
        orderMode: order,
      })
      toast.success(`Cercle créé${r.simulated ? ' (simulé)' : ''}`, `tx ${r.hash.slice(0, 10)}…`)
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
        <IconBack /> Cercles
      </Link>
      <h1 style={{ margin: '8px 0 24px' }}>Créer un cercle</h1>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="amount">Cotisation par membre et par tour</label>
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
            Chaque membre verse ce montant à chaque tour, y compris le bénéficiaire.
          </span>
          <span id="amount-err" className="err" role={touched && amountError ? 'alert' : undefined}>
            {touched && amountError}
          </span>
        </div>

        <fieldset className="field">
          <legend className="label">Jeton</legend>
          <div className="choices two">
            {client.tokens.map((t) => (
              <label key={t.address} className="choice">
                <input type="radio" name="token" checked={token === t.address} onChange={() => setToken(t.address)} />
                <div>
                  <b>{t.symbol}</b>
                  <small>{t.isDemo ? 'Jeton de démonstration, sans valeur' : 'Dollar numérique de test (testnet)'}</small>
                </div>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <span id="members-label" className="label" style={{ fontWeight: 600 }}>Nombre de membres</span>
          <div className="stepper" role="group" aria-labelledby="members-label">
            <button type="button" aria-label="Un membre de moins" disabled={members <= 3} onClick={() => setMembers((m) => m - 1)}>−</button>
            <output aria-live="polite">{members}</output>
            <button type="button" aria-label="Un membre de plus" disabled={members >= 12} onClick={() => setMembers((m) => m + 1)}>+</button>
          </div>
          <span className="hint">Entre 3 et 12. Le cercle dure autant de tours que de membres.</span>
        </div>

        <div className="field">
          <span id="mult-label" className="label" style={{ fontWeight: 600 }}>Caution</span>
          <div className="stepper" role="group" aria-labelledby="mult-label">
            <button type="button" aria-label="Caution moins élevée" disabled={safeMult <= 0} onClick={() => setMult(safeMult - 1)}>−</button>
            <output aria-live="polite">{safeMult} ×</output>
            <button type="button" aria-label="Caution plus élevée" disabled={safeMult >= maxMult} onClick={() => setMult(safeMult + 1)}>+</button>
          </div>
          <span className="hint">
            Déposée à l'entrée, elle couvre {safeMult === 0 ? 'aucun tour manqué' : `jusqu'à ${safeMult} tour${safeMult > 1 ? 's' : ''} manqué${safeMult > 1 ? 's' : ''}`} et
            revient à la fin du cercle. Plus elle est élevée, moins un défaut pénalise le groupe.
          </span>
        </div>

        <div className="field">
          <label htmlFor="period">Durée d'un tour</label>
          <select id="period" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {PERIODS.map((p) => (
              <option key={p.v} value={p.v}>
                {p.label}{p.note ? ` (${p.note})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="grace">Délai de grâce après l'échéance</label>
          <select id="grace" value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
            {GRACES.map((p) => (
              <option key={p.v} value={p.v}>{p.label}</option>
            ))}
          </select>
          <span className="hint">Passé ce délai, un membre qui n'a pas payé est en défaut.</span>
        </div>

        <fieldset className="field">
          <legend className="label">Ordre des bénéficiaires</legend>
          <div className="choices two">
            <label className="choice">
              <input type="radio" name="order" checked={order === 'Join'} onChange={() => setOrder('Join')} />
              <div><b>Ordre d'arrivée</b><small>Prévisible et vérifiable.</small></div>
            </label>
            <label className="choice">
              <input type="radio" name="order" checked={order === 'Random'} onChange={() => setOrder('Random')} />
              <div><b>Tirage au sort</b><small>Équitable entre proches, pas pour de gros enjeux.</small></div>
            </label>
          </div>
        </fieldset>

        <div className="summary" aria-live="polite">
          <div className="row"><span>Cagnotte reçue à chaque tour</span><span className="amount">{formatAmount(pot)} {tokenInfo.symbol}</span></div>
          <div className="row"><span>Caution à déposer maintenant</span><span className="amount">{formatAmount(guarantee)} {tokenInfo.symbol}</span></div>
          <div className="row"><span>Durée totale</span><span className="amount">{formatDuration(period * members)}</span></div>
        </div>

        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
          {busy && <Spinner />}
          {session ? 'Créer le cercle' : 'Connecter un portefeuille pour créer'}
        </button>
      </form>
      {connect && <WalletDialog simulated={client.mode === 'mock'} onClose={() => setConnect(false)} />}
    </>
  )
}
