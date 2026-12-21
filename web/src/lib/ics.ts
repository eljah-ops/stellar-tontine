/** Génération d'un fichier iCalendar (RFC 5545) côté client : lignes terminées par CRLF, repliées à 75 octets. */

const enc = new TextEncoder()

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Date UTC au format iCalendar : 20261231T180000Z. */
export function icsDate(ts: number): string {
  return new Date(ts * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** Replie une ligne à 75 octets maximum (continuation : CRLF + espace), sans couper un caractère multi-octets. */
export function fold(line: string): string {
  if (enc.encode(line).length <= 75) return line
  const out: string[] = []
  let cur = ''
  let bytes = 0
  let limit = 75
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (bytes + n > limit) {
      out.push(cur)
      cur = ''
      bytes = 0
      limit = 74 // l'espace de continuation compte dans les 75 octets
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

export interface IcsEvent {
  uid: string
  title: string
  description: string
  url: string
  /** Début de l'événement (s Unix). */
  start: number
  /** Durée (s). */
  duration?: number
  /** Rappels avant l'événement, en secondes. */
  alarms: number[]
  /** Texte affiché par chaque rappel. */
  alarmText: string
  now?: number
}

/** Durée négative iCalendar : 86400 → -PT24H, 3600 → -PT1H. */
const trigger = (s: number) => {
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  const parts = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}`
  return parts ? `-PT${parts}` : '-PT0S'
}

export function buildIcs(e: IcsEvent): string {
  const stamp = icsDate(e.now ?? Math.floor(Date.now() / 1000))
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cercle//Rappels//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsDate(e.start)}`,
    `DTEND:${icsDate(e.start + (e.duration ?? 1800))}`,
    `SUMMARY:${escapeText(e.title)}`,
    `DESCRIPTION:${escapeText(e.description)}`,
    `URL:${e.url}`,
    ...e.alarms.flatMap((a) => ['BEGIN:VALARM', `TRIGGER:${trigger(a)}`, 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.alarmText)}`, 'END:VALARM']),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** Déclenche le téléchargement d'un fichier texte dans le navigateur. */
export function download(filename: string, content: string, type = 'text/calendar;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
