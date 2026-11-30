export const formatPrice = (n: number) =>
  '$ ' + n.toLocaleString('es-AR', { maximumFractionDigits: 2 })

/** "+$800" para los extras; vacío si no suma. */
export const formatDelta = (n: number) => (n > 0 ? '+' + formatPrice(n) : '')

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)

export const isValidSlug = (s: string) => /^[a-z0-9-]{3,40}$/.test(s)

export const parseMoney = (s: string) => Number(s.replace(/\./g, '').replace(',', '.')) || 0

/** Formatea mientras se escribe: "12500" → "12.500". */
export function maskMoney(value: string) {
  const raw = value.replace(/[^\d,]/g, '')
  const [ent, dec] = raw.split(',')
  const withDots = ent ? Number(ent).toLocaleString('es-AR') : ''
  return dec !== undefined ? `${withDots},${dec.slice(0, 2)}` : withDots
}

export const showMoney = (n: number) => (n ? n.toLocaleString('es-AR', { maximumFractionDigits: 2 }) : '')

/** Inicio del día de hoy en Buenos Aires, en ISO. */
export function startOfTodayAR() {
  const now = new Date()
  const ar = new Date(now.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }))
  const offset = now.getTime() - ar.getTime()
  ar.setHours(0, 0, 0, 0)
  return new Date(ar.getTime() + offset).toISOString()
}
