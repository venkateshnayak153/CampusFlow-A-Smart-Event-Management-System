// The college runs on IST: instants travel as UTC ISO strings and are converted only here.
const TZ = 'Asia/Kolkata'
const fmt = (options) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...options })
const dateF = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const timeF = fmt({ hour: 'numeric', minute: '2-digit', hour12: true })
const keyF = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const hhmmF = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

const valid = (v) => v && !Number.isNaN(new Date(v).getTime())
export const formatDate = (v) => (valid(v) ? dateF.format(new Date(v)) : '—')
export const formatTime = (v) => (valid(v) ? timeF.format(new Date(v)) : '—')
export const formatDateTime = (v) => (valid(v) ? `${formatDate(v)}, ${formatTime(v)}` : '—')
export const formatRange = (a, b) => `${formatTime(a)} – ${formatTime(b)} IST`
export const dateKey = (v) => (valid(v) ? keyF.format(new Date(v)) : '')
export const timeKey = (v) => (valid(v) ? hhmmF.format(new Date(v)) : '')
/** 'YYYY-MM-DD' + 'HH:mm' (IST) -> UTC ISO string, or '' if incomplete. */
export const toIso = (date, time) => {
  if (!date || !time) return ''
  const d = new Date(`${date}T${time}:00+05:30`)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}
export const titleCase = (s = '') => String(s).replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
