type ShopHours = { isOpen: boolean; schedule?: Schedule | undefined; pro?: boolean }

/** Horario de un día. `null` = ese día no abre. */
export type DayHours = { open: string; close: string } | null

/** Horario semanal. `days[0]` es domingo, como `Date.getDay()`. */
export type Schedule = { auto: boolean; days: DayHours[] }

export const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
/** Orden para mostrar: de lunes a domingo. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

export const DEFAULT_SCHEDULE: Schedule = {
  auto: false,
  days: [null, ...Array.from({ length: 6 }, () => ({ open: '11:00', close: '16:00' }))],
}

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
/** Cierra pasada la medianoche (ej. 20:00 a 02:00). */
const overnight = (h: { open: string; close: string }) => toMin(h.close) <= toMin(h.open)

/** Día de la semana y minutos del día en Argentina (UTC-3, sin horario de verano). */
function arNow(now: number) {
  const d = new Date(now - 3 * 3600_000)
  return { day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

/** El horario del local. Abrir y cerrar solo es de Pro: en Gratis (pro === false) manda el botón. */
export const scheduleOf = (shop: { schedule?: Schedule | undefined; pro?: boolean }): Schedule => {
  const s = shop.schedule ?? DEFAULT_SCHEDULE
  return shop.pro === false && s.auto ? { ...s, auto: false } : s
}

/** ¿El horario dice que está abierto ahora? */
export function openBySchedule(s: Schedule, now = Date.now()): boolean {
  const { day, min } = arNow(now)
  const today = s.days[day]
  if (today) {
    const o = toMin(today.open), c = toMin(today.close)
    if (overnight(today) ? min >= o : min >= o && min < c) return true
  }
  // Lo que quedó abierto de anoche (ej. ayer de 20:00 a 02:00).
  const y = s.days[(day + 6) % 7]
  return !!y && overnight(y) && min < toMin(y.close)
}

/** Si el local está tomando pedidos: según el horario o el botón manual. */
export function isShopOpen(shop: ShopHours, now = Date.now()): boolean {
  const s = scheduleOf(shop)
  return s.auto ? openBySchedule(s, now) : shop.isOpen
}

/** "16:00" si está abierto por horario: a qué hora cierra. */
export function closingTime(s: Schedule, now = Date.now()): string | null {
  if (!openBySchedule(s, now)) return null
  const { day, min } = arNow(now)
  const y = s.days[(day + 6) % 7]
  if (y && overnight(y) && min < toMin(y.close)) return y.close
  return s.days[day]?.close ?? null
}

/** "hoy a las 19:00", "mañana a las 11:00", "el jueves a las 11:00". */
export function nextOpening(s: Schedule, now = Date.now()): string | null {
  const { day, min } = arNow(now)
  for (let offset = 0; offset <= 7; offset++) {
    const d = (day + offset) % 7
    const h = s.days[d]
    if (!h || (offset === 0 && toMin(h.open) <= min)) continue
    const when = offset === 0 ? 'hoy' : offset === 1 ? 'mañana' : `el ${DAY_NAMES[d].toLowerCase()}`
    return `${when} a las ${h.open}`
  }
  return null
}

/** Valida lo que llega del navegador. Tira un Error con el motivo. */
export function cleanSchedule(raw: unknown): Schedule {
  const r = raw as { auto?: unknown; days?: unknown } | null
  if (!r || typeof r !== 'object' || !Array.isArray(r.days) || r.days.length !== 7) throw new Error('Horario inválido')
  const days = r.days.map((d, i): DayHours => {
    if (d === null) return null
    const h = d as { open?: unknown; close?: unknown }
    if (typeof h.open !== 'string' || typeof h.close !== 'string' || !TIME_RE.test(h.open) || !TIME_RE.test(h.close))
      throw new Error(`Revisá el horario del ${DAY_NAMES[i].toLowerCase()}`)
    if (h.open === h.close) throw new Error(`El ${DAY_NAMES[i].toLowerCase()} abre y cierra a la misma hora`)
    return { open: h.open, close: h.close }
  })
  return { auto: r.auto === true, days }
}
