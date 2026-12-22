import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconBack, IconCheck } from '../components/Icons'
import { Spinner } from '../components/ui'
import { CONFIG } from '../config'
import { useContract } from '../contract'
import { useI18n } from '../i18n'
import type { Key } from '../i18n/fr'
import { DemoRunner, STEP_IDS, type Role } from '../lib/demo'
import { formatAmount, shortAddress } from '../lib/format'

const ROLE_KEY: Record<Role, Key> = { me: 'demo.role.me', a: 'demo.role.a', b: 'demo.role.b' }

/** Démo guidée en direct : vrai cercle sur le testnet avec des comptes jetables, un défaut volontaire, une clôture, un retrait. */
export function Demo() {
  const { client } = useContract()
  const { t } = useI18n()
  const runner = useMemo(() => new DemoRunner(client), [client])
  const [, setTick] = useState(0)
  useEffect(() => runner.subscribe(() => setTick((n) => n + 1)), [runner])
  useEffect(() => () => runner.stop(), [runner])
  const s = runner.state
  const doneCount = s ? STEP_IDS.filter((id) => s.steps[id].status === 'done').length : 0
  const failed = s ? STEP_IDS.find((id) => s.steps[id].status === 'error') : undefined
  const started = doneCount > 0 || runner.running || !!failed

  if (client.mode !== 'chain') {
    return (
      <>
        <Link to="/" className="back"><IconBack /> {t('common.back')}</Link>
        <p className="notice">{t('demo.chain_only')}</p>
      </>
    )
  }

  return (
    <>
      <Link to="/" className="back"><IconBack /> {t('common.back')}</Link>
      <h1>{t('demo.title')}</h1>
      <p className="muted">{t('demo.lead')}</p>
      <p className="warnbox" role="note">{t('demo.warn')}</p>

      {s && (
        <ul className="demo-accounts" aria-label={t('demo.accounts')}>
          {(['me', 'a', 'b'] as Role[]).map((r) => (
            <li key={r}>
              <b>{t(ROLE_KEY[r])}</b>{' '}
              <a className="mono" href={`https://stellar.expert/explorer/testnet/account/${s.addrs[r]}`} target="_blank" rel="noreferrer">{shortAddress(s.addrs[r])} ↗</a>
            </li>
          ))}
        </ul>
      )}

      <div className="demo-bar">
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={STEP_IDS.length} aria-valuenow={doneCount} aria-label={t('demo.progress', { a: doneCount, b: STEP_IDS.length })}>
          <i style={{ transform: `scaleX(${doneCount / STEP_IDS.length})`, width: '100%' }} />
        </div>
        <span className="muted num">{t('demo.progress', { a: doneCount, b: STEP_IDS.length })}</span>
      </div>

      <div className="demo-actions">
        {!runner.running && !runner.finished && (
          <button className="btn btn-primary" onClick={() => runner.run()}>
            {failed ? t('demo.retry') : started ? t('demo.resume') : t('demo.start')}
          </button>
        )}
        {runner.running && (
          <button className="btn" onClick={() => runner.stop()}>{t('demo.stop')}</button>
        )}
        {started && !runner.running && (
          <button className="btn" onClick={() => runner.reset()}>{t('demo.restart')}</button>
        )}
      </div>
      <p className="muted" aria-live="polite">{runner.running ? t('demo.running') : ''}</p>

      <ol className="demo-steps">
        {STEP_IDS.map((id, i) => {
          const st = s?.steps[id]
          const status = st?.status ?? 'pending'
          return (
            <li key={id} className={`demo-step ${status}`} aria-current={status === 'running' ? 'step' : undefined}>
              <span className="demo-n" aria-hidden="true">
                {status === 'done' ? <IconCheck width={16} height={16} /> : status === 'running' ? <Spinner /> : i + 1}
              </span>
              <div>
                <b>{t(`demo.s.${id}.t` as Key)}</b>
                <p className="muted">{t(`demo.s.${id}.d` as Key)}</p>
                {id === 'wait' && status === 'running' && runner.waitLeft !== null && (
                  <p className="big num" role="timer" aria-live="off">{t('demo.wait_left', { n: runner.waitLeft })}</p>
                )}
                {st?.note && <p>{t(st.note.key as Key, st.note.params)}</p>}
                {st?.hash && st.url && (
                  <a className="mono" href={st.url} target="_blank" rel="noreferrer">{st.hash.slice(0, 10)}…{st.hash.slice(-8)} ↗</a>
                )}
                {st?.error && (
                  <p className="alert" role="alert">{st.error} <span className="muted">{t('demo.error_help')}</span></p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {runner.finished && s && (
        <section className="card demo-summary" aria-labelledby="demo-sum">
          <h2 id="demo-sum">{t('demo.sum.title')}</h2>
          <ul>
            <li>{t('demo.sum.1')}</li>
            <li>{t('demo.sum.2', { defaults: s.result?.defaultsB ?? 1 })}</li>
            <li>{t('demo.sum.3', { amount: formatAmount(s.result?.claimed ?? 0n) })}</li>
            <li>{t('demo.sum.4')}</li>
          </ul>
          <div className="demo-actions">
            {s.circleId !== null && <Link className="btn btn-primary" to={`/cercle/${s.circleId}`}>{t('demo.sum.open')}</Link>}
            <Link className="btn" to="/preuves">{t('shell.nav.proofs')}</Link>
            <Link className="btn" to="/nouveau">{t('home.create')}</Link>
          </div>
          <p className="muted">{t('demo.contract', { id: `${CONFIG.contractId.slice(0, 6)}…${CONFIG.contractId.slice(-6)}` })}</p>
        </section>
      )}
    </>
  )
}
