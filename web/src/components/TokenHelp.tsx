import { useState } from 'react'
import { useContract } from '../contract'
import type { TokenInfo } from '../contract/types'
import { useI18n } from '../i18n'
import { addTrustline, fetchAccountStatus } from '../lib/account'
import { describeError } from '../lib/errors'
import { formatAmount } from '../lib/format'
import { useQuery } from '../lib/hooks'
import { useWallet } from '../wallet/WalletContext'
import { IconCheck } from './Icons'
import { Spinner } from './ui'
import { useToast } from './Toasts'

/** Aide sous le choix du jeton : solde, ligne de confiance guidée, lien vers la faucet. Rien pour le XLM natif. */
export function TokenHelp({ token }: { token: TokenInfo }) {
  const { client } = useContract()
  const { session } = useWallet()
  const { t } = useI18n()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const address = session?.address
  const needsLine = client.mode === 'chain' && !!token.issuer
  const status = useQuery(async () => (address && needsLine ? fetchAccountStatus(address) : null), [address, needsLine])
  const balance = useQuery(async () => (address && client.mode === 'chain' ? client.balanceOf(token.address, address) : null), [client, address, token.address])
  if (client.mode !== 'chain' || (!token.faucetUrl && !needsLine)) return null
  const st = status.data
  const hasLine = st?.lines[token.symbol]

  async function trust() {
    if (!address || !token.issuer) return
    setBusy(true)
    try {
      await addTrustline(address, token.symbol, token.issuer)
      toast.success(t('token.trust.done', { symbol: token.symbol }))
      status.reload()
    } catch (e) {
      toast.failure(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="token-help card" role="group" aria-label={t('token.trust.title', { symbol: token.symbol })}>
      {address && st?.funded && needsLine &&
        (hasLine ? (
          <p><span className="chip chip-active"><IconCheck width={12} height={12} /> {t('token.trust.ok', { symbol: token.symbol })}</span></p>
        ) : (
          <>
            <p className="muted">{t('token.trust.body')}</p>
            <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={trust}>
              {busy && <Spinner />} {t('token.trust.button', { symbol: token.symbol })}
            </button>
          </>
        ))}
      {address && balance.data != null && (
        <p className="muted">{t('token.balance', { amount: `${formatAmount(balance.data, token.decimals ?? 7)} ${token.symbol}` })}</p>
      )}
      {token.faucetUrl && (
        <p>
          <a href={token.faucetUrl} target="_blank" rel="noreferrer">{t('token.faucet')}</a>
          <br />
          <span className="muted">{t('token.faucet.note')}</span>
        </p>
      )}
    </div>
  )
}
