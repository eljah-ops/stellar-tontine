import { useMemo, useState } from 'react'
import qrcode from 'qrcode-generator'
import type { Circle, Member, TokenInfo } from '../contract/types'
import { useI18n } from '../i18n'
import { formatAmount } from '../lib/format'
import { circleName, guaranteeOf, money } from '../lib/circle'
import { useToast } from './Toasts'
import { Dialog } from './ui'
import { IconCopy, IconWhatsApp } from './Icons'
import { useWallet } from '../wallet/WalletContext'
import { WalletDialog } from './WalletDialog'
import { useContract } from '../contract'

/** Lien d'invitation : la page du cercle, ouvrable depuis n'importe quel appareil. */
// eslint-disable-next-line react-refresh/only-export-components
export const inviteUrl = (id: number) => `${location.origin}${location.pathname}#/cercle/${id}`

/** QR code généré dans le navigateur (aucun service externe), rendu en SVG. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
    return { path: d, size: n + 8 }
  }, [text])
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#1b2b24" />
    </svg>
  )
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

export function ShareDialog({ circle: c, token, onClose }: { circle: Circle; token: TokenInfo; onClose: () => void }) {
  const { t } = useI18n()
  const toast = useToast()
  const url = inviteUrl(c.id)
  const message = t('share.msg', { name: circleName(c), amount: token.unresolved ? formatAmount(c.contribution) : money(c.contribution, token), members: c.maxMembers, url })
  return (
    <Dialog title={t('share.title', { name: circleName(c) })} onClose={onClose}>
      <p className="muted">{t('share.lead')}</p>
      <a className="btn btn-primary btn-block" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
        <IconWhatsApp width={20} height={20} />
        {t('share.whatsapp')}
      </a>
      <button
        className="btn btn-block"
        onClick={async () => {
          if (await copyText(url)) toast.success(t('share.copied'))
        }}
      >
        <IconCopy width={20} height={20} />
        {t('share.copy')}
      </button>
      <code className="cmd share-url">{url}</code>
      <div className="qr-wrap">
        <QrCode text={url} label={t('share.qr')} />
        <p className="muted">{t('share.qr')}</p>
      </div>
      <button className="btn btn-block" onClick={onClose}>
        {t('common.close')}
      </button>
    </Dialog>
  )
}

/** Page d'arrivée d'un lien d'invitation, pour quelqu'un qui n'a pas encore de compte. */
export function InviteCard({ circle: c, members, token }: { circle: Circle; members: Member[]; token: TokenInfo }) {
  const { t, tp } = useI18n()
  const { client } = useContract()
  const { session } = useWallet()
  const [open, setOpen] = useState(false)
  if (session) return null
  const free = c.maxMembers - members.length
  return (
    <section className="invite" aria-labelledby="invite-title">
      <p className="eyebrow">{t('app.name')}</p>
      <h1 id="invite-title">{t('invite.title', { name: circleName(c) })}</h1>
      <p className="invite-sum">
        {t('invite.summary', {
          amount: money(c.contribution, token),
          places: free > 0 ? tp('invite.places', free, { max: c.maxMembers }) : t('detail.full'),
        })}
      </p>
      <ol className="invite-steps">
        <li>{t('invite.step1')}</li>
        <li>{t('invite.step2', { symbol: token.symbol })}</li>
        <li>{t('invite.step3', { amount: money(guaranteeOf(c), token) })}</li>
      </ol>
      <button className="btn btn-primary btn-block" onClick={() => setOpen(true)}>
        {t('invite.start')}
      </button>
      <p className="muted invite-safe">{t('invite.safe')}</p>
      {open && <WalletDialog simulated={client.mode === 'mock'} onClose={() => setOpen(false)} />}
    </section>
  )
}
