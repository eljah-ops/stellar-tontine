import { useState } from 'react'
import { Link } from 'react-router-dom'
import { rpc } from 'tontine-client'
import { IconBack, IconCheck } from '../components/Icons'
import { Spinner } from '../components/ui'
import { CONFIG } from '../config'
import { useContract } from '../contract'
import { useI18n } from '../i18n'
import type { Key } from '../i18n/fr'
import { useQuery } from '../lib/hooks'
import { DEPLOY_TX, PROOFS, WASM_HASH, type Proof } from '../proofs'

const server = new rpc.Server(CONFIG.rpcUrl)
const GROUPS = ['demo', 'twelve', 'qa'] as const

type Check = { state: 'idle' | 'busy' } | { state: 'ok'; ledger: number; at: string } | { state: 'bad'; why: string }

function ProofRow({ p }: { p: Proof }) {
  const { t } = useI18n()
  const [check, setCheck] = useState<Check>({ state: 'idle' })
  async function verify() {
    setCheck({ state: 'busy' })
    try {
      const r = await server.getTransaction(p.hash)
      if (r.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        setCheck({ state: 'ok', ledger: r.ledger, at: new Date(r.createdAt * 1000).toLocaleString() })
      } else if (r.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
        // le RPC public ne garde qu'une fenêtre récente : une transaction ancienne reste visible dans l'explorateur
        setCheck({ state: 'bad', why: t('proofs.not_in_window') })
      } else {
        setCheck({ state: 'bad', why: t('proofs.failed') })
      }
    } catch {
      setCheck({ state: 'bad', why: t('err.Network') })
    }
  }
  return (
    <li className="proof-row">
      <div>
        <b>{t(`proof.${p.id}` as Key)}</b>
        <div>
          <a href={`${CONFIG.explorerTxUrl}${p.hash}`} target="_blank" rel="noreferrer" className="mono">
            {p.hash.slice(0, 10)}…{p.hash.slice(-8)} ↗
          </a>
        </div>
        <div className="muted" role="status" aria-live="polite">
          {check.state === 'ok' && (
            <span className="chip chip-active">
              <IconCheck width={12} height={12} /> {t('proofs.ok', { ledger: check.ledger })} · {check.at}
            </span>
          )}
          {check.state === 'bad' && check.why}
        </div>
      </div>
      <button className="btn btn-small" onClick={verify} disabled={check.state === 'busy'}>
        {check.state === 'busy' && <Spinner />} {t('proofs.verify')}
      </button>
    </li>
  )
}

export function Proofs() {
  const { t } = useI18n()
  const { client } = useContract()
  const count = useQuery(async () => (await client.listCircles()).length, [client])
  return (
    <>
      <Link to="/" className="back">
        <IconBack /> {t('common.back')}
      </Link>
      <h1>{t('proofs.title')}</h1>
      <p className="muted">{t('proofs.lead')}</p>

      <section className="card proof" aria-labelledby="pf-contract">
        <h2 id="pf-contract">{t('proofs.contract')}</h2>
        <dl className="proof-facts">
          <dt>{t('home.proof.contract')}</dt>
          <dd><a className="mono" href={`${CONFIG.explorerContractUrl}${CONFIG.contractId}`} target="_blank" rel="noreferrer">{CONFIG.contractId} ↗</a></dd>
          <dt>{t('proofs.wasm')}</dt>
          <dd className="mono wrap">{WASM_HASH}</dd>
          <dt>{t('proofs.deploy')}</dt>
          <dd><a className="mono" href={`${CONFIG.explorerTxUrl}${DEPLOY_TX}`} target="_blank" rel="noreferrer">{DEPLOY_TX.slice(0, 10)}…{DEPLOY_TX.slice(-8)} ↗</a></dd>
          <dt>{t('home.proof.circles')}</dt>
          <dd className="num">{client.mode === 'chain' && count.data !== undefined ? count.data : '…'}</dd>
        </dl>
      </section>

      {GROUPS.map((g) => (
        <section key={g} aria-labelledby={`pf-${g}`}>
          <h2 id={`pf-${g}`}>{t(`proofs.group.${g}` as Key)}</h2>
          <p className="muted">{t(`proofs.group.${g}.d` as Key)}</p>
          <ul className="proof-list">
            {PROOFS.filter((p) => p.group === g).map((p) => (
              <ProofRow key={p.hash} p={p} />
            ))}
          </ul>
        </section>
      ))}
      <p className="muted">{t('home.proof.honest')}</p>
    </>
  )
}
