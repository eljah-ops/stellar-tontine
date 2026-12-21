import { useEffect, useState } from 'react'
import type { Circle, Member, RoundStatus, TokenInfo } from '../contract/types'
import { useI18n } from '../i18n'
import { CONFIG } from '../config'
import { circleName, money } from '../lib/circle'
import { formatDate, formatRemaining } from '../lib/format'
import { buildIcs, download } from '../lib/ics'
import { useToast } from './Toasts'
import { IconClock, IconWhatsApp } from './Icons'
import { inviteUrl } from './Share'

const KEY = 'cercle.notifications'
const HOUR = 3600

/** Notifications locales : seulement si l'utilisateur les a demandées, et tant que l'onglet ou la PWA reste ouvert. */
function useLocalNotifications(enabled: boolean, title: string, body: (left: string) => string, target: number, active: boolean) {
  useEffect(() => {
    if (!enabled || !active || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const timers: number[] = []
    for (const before of [24 * HOUR, HOUR]) {
      const delay = (target - before) * 1000 - Date.now()
      // setTimeout plafonne à ~24,8 jours ; au-delà, on replanifiera à la prochaine visite
      if (delay > 0 && delay < 2 ** 31 - 1) {
        timers.push(window.setTimeout(() => new Notification(title, { body: body(before === HOUR ? '1 h' : '24 h'), tag: `cercle-${target}-${before}` }), delay))
      }
    }
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, active, target, title])
}

export function Reminders({ circle: c, round, token, now, me }: { circle: Circle; round: RoundStatus; token: TokenInfo; now: number; me?: Member }) {
  const { t } = useI18n()
  const toast = useToast()
  const iPaid = me ? round.paid.find((p) => p.address === me.address)?.paid : undefined
  const inGrace = now >= round.deadline && now < round.graceEnd
  const closed = now >= round.graceEnd
  const target = inGrace ? round.graceEnd : round.deadline
  const rem = formatRemaining(target, now)
  const name = circleName(c)
  const url = inviteUrl(c.id)
  const supported = typeof Notification !== 'undefined'
  const [perm, setPerm] = useState<NotificationPermission>(() => (supported ? Notification.permission : 'denied'))
  const [on, setOn] = useState(() => localStorage.getItem(KEY) === '1')

  useLocalNotifications(on && perm === 'granted', t('remind.notif.title', { name }), (left) => t('remind.notif.body', { name, left }), target, !closed && iPaid !== true)

  if (closed) return null
  const when = formatDate(target)
  const amount = money(c.contribution, token)

  function agenda() {
    const ics = buildIcs({
      uid: `${CONFIG.contractId}-circle-${c.id}-round-${round.round}@cercle`,
      title: t('remind.ics.title', { name, amount }),
      description: t('remind.ics.desc', { name, amount, url }),
      url,
      start: round.deadline,
      alarms: [24 * HOUR, HOUR],
      alarmText: t('remind.ics.alarm', { name }),
    })
    download(`cercle-${c.id}-tour-${round.round + 1}.ics`, ics)
    toast.success(t('remind.ics.done'))
  }

  const wa = `https://wa.me/?text=${encodeURIComponent(t('remind.wa.msg', { name, when, amount, url }))}`

  async function toggleNotifications() {
    if (on) {
      localStorage.removeItem(KEY)
      setOn(false)
      return
    }
    // la permission n'est demandée qu'ici, à l'appui du bouton
    const p = await Notification.requestPermission()
    setPerm(p)
    if (p === 'granted') {
      localStorage.setItem(KEY, '1')
      setOn(true)
      toast.success(t('remind.notif.on'))
    }
  }

  return (
    <section className="card reminders" aria-labelledby="remind-title">
      <h2 id="remind-title">{t('remind.title')}</h2>
      <p className="remind-next">
        <IconClock width={20} height={20} />
        <span>
          <b>{inGrace ? t('remind.grace_end') : t('remind.deadline')}</b> {when} · {t('remind.in', { time: rem.text })}
        </span>
      </p>
      {me && iPaid === false && <p className="alert" role="status">{t('remind.left', { time: rem.text, amount })}</p>}
      {me && iPaid === true && <p className="muted">{t('remind.paid')}</p>}
      <div className="remind-actions">
        <button className="btn btn-block" onClick={agenda}>{t('remind.agenda')}</button>
        <a className="btn btn-block" href={wa} target="_blank" rel="noreferrer">
          <IconWhatsApp width={20} height={20} /> {t('remind.wa')}
        </a>
        {supported && perm !== 'denied' && (
          <button className="btn btn-block" onClick={toggleNotifications} aria-pressed={on && perm === 'granted'}>
            {on && perm === 'granted' ? t('remind.notif.disable') : t('remind.notif.enable')}
          </button>
        )}
      </div>
      {supported && perm === 'denied' && <p className="muted">{t('remind.notif.denied')}</p>}
      <p className="muted">{t('remind.notif.limit')}</p>
    </section>
  )
}
