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
function LiveDemo() {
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
      <p className="notice">{t('demo.chain_only')}</p>
    )
  }

  return (
    <>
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

/** Une étape du cycle réel du cercle n°22 (USDC de Circle), avec les hashes des transactions. */
const REPLAY: { id: string; hashes: string[] }[] = [
  { id: 'create', hashes: ['5a9aac5e36f6143348a2197f7a8aa1ad1ee10ac7acdb84ce2fee2db11fb6adc3'] },
  { id: 'join', hashes: ['3c8f8e4fd97974d8a0ee189ebe963e4f80772cda8d55a80c06971d9af7c401b8', '245de8ea0817126cd9f12ca0e14f80749cfee361e81221bf6aa77533cfd4db54'] },
  { id: 'start', hashes: ['58af74aa827472d7f88042812dcc4364a92cba8596f3be3a09e70a3a40824d82'] },
  { id: 'pay', hashes: ['b3ba5ea1712621e88ff73db2c046efdc6ce0898b33527b18363413840a6d801b', '50a6875971f8ecd6cc6f913e2a7a9bbe3e8f71590fd48ff48d13fafaca96198d'] },
  { id: 'settle', hashes: ['ac15b8f8183444ea572857056a3f5fbaa7f8cff8832ce02c051927ea9df9662f'] },
  { id: 'rounds', hashes: ['5a17e4e6a759f934797fcf5f7a038636c7ad1bab99497b7cac73b4c50379a102', 'f6c11620e88b535ed8b341868e5702382d8134f090fece8b9b2c3225218d628b'] },
  { id: 'claim', hashes: ['8114671aeec0c7337a5c1468cf1cb93a37bb0563526185876814845111f62036', '7474da302af4546dcd4c94a6633f441746cdd4f59f01e6a94cd4e7c165545b15', 'e43777dd8cb412492bc76e7fa296e757897e6601c2f604901764e25203fa51bc'] },
]

/** Page « Essayer » : le cycle réel du cercle n°22 rejoué pas à pas, puis (en option) la démo en direct. */
export function Demo() {
  const { t } = useI18n()
  return (
    <>
      <Link to="/" className="back"><IconBack /> {t('common.back')}</Link>
      <h1>{t('replay.title')}</h1>
      <p className="muted">{t('replay.lead')}</p>
      <ol className="demo-steps">
        {REPLAY.map((st, i) => (
          <li key={st.id} className="demo-step done">
            <span className="demo-n" aria-hidden="true"><IconCheck width={16} height={16} /></span>
            <div>
              <b>{i + 1}. {t(`replay.s.${st.id}.t` as Key)}</b>
              <p className="muted">{t(`replay.s.${st.id}.d` as Key)}</p>
              {st.hashes.map((h) => (
                <p key={h}>
                  <a className="mono" href={`https://stellar.expert/explorer/testnet/tx/${h}`} target="_blank" rel="noreferrer">{h.slice(0, 10)}…{h.slice(-8)} ↗</a>
                </p>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <section className="card demo-summary" aria-labelledby="replay-sum">
        <h2 id="replay-sum">{t('replay.sum.title')}</h2>
        <ul>
          <li>{t('replay.sum.1')}</li>
          <li>{t('replay.sum.2')}</li>
          <li>{t('replay.sum.3')}</li>
        </ul>
        <div className="demo-actions">
          <Link className="btn btn-primary" to="/cercle/22">{t('replay.open')}</Link>
          <Link className="btn" to="/preuves">{t('shell.nav.proofs')}</Link>
        </div>
        <p className="muted">{t('demo.contract', { id: `${CONFIG.contractId.slice(0, 6)}…${CONFIG.contractId.slice(-6)}` })}</p>
      </section>
      <details className="card">
        <summary>{t('replay.live')}</summary>
        <p className="notice">{t('replay.live_warn')}</p>
        <LiveDemo />
      </details>
    </>
  )
}
