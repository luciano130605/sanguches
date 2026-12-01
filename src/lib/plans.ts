/** Planes del producto. Lo usan el servidor, el panel y la landing. */

export type PlanId = 'free' | 'pro'
export type BillingCycle = 'monthly' | 'yearly'

/** Pedidos por mes en el plan gratis. */
export const FREE_ORDER_LIMIT = 300

/** Precios en pesos. Anual = 10 meses (2 de regalo). */
export const PRICES: Record<BillingCycle, number> = { monthly: 15000, yearly: 150000 }
export const CYCLE_LABEL: Record<BillingCycle, string> = { monthly: 'mensual', yearly: 'anual' }

/** Lo que cambia entre planes (para la landing y el panel). */
export const PLAN_ROWS: { label: string; free: string | boolean; pro: string | boolean }[] = [
  { label: 'Pedidos por QR', free: `Hasta ${FREE_ORDER_LIMIT} por mes`, pro: 'Ilimitados' },
  { label: 'Menú, caja, cocina y llamador', free: true, pro: true },
  { label: 'Logo y combos', free: true, pro: true },
  { label: 'Abrir y cerrar solo según tu horario', free: false, pro: true },
  { label: 'Pedidos de grupo', free: false, pro: true },
  { label: 'Notificación al celular del cliente', free: false, pro: true },
  { label: 'Opiniones de los clientes', free: false, pro: true },
  { label: 'Color de tu marca', free: false, pro: true },
  { label: 'Botones de Instagram y reseñas en Google', free: false, pro: true },
  { label: 'Tiempo estimado a tu medida', free: false, pro: true },
  { label: 'Sin “Hecho con Sanguchería QR”', free: false, pro: true },
]

type PlanFields = { plan?: PlanId; planUntil?: string | null }

/** ¿Tiene Pro vigente ahora? */
export const isPro = (s: PlanFields, now = Date.now()) =>
  s.plan === 'pro' && !!s.planUntil && new Date(s.planUntil).getTime() > now

/** Pro para siempre (código de regalo). */
export const FOREVER = '9999-12-31T00:00:00.000Z'
export const isForever = (until: string | null | undefined) => until === FOREVER

/** Suma meses a partir de hoy, o desde que vence si todavía está vigente. */
export function extendMonths(currentUntil: string | null | undefined, months: number, now = Date.now()) {
  const base = new Date(Math.max(now, currentUntil ? new Date(currentUntil).getTime() : 0))
  base.setMonth(base.getMonth() + months)
  return base.toISOString()
}

/** Suma un mes o un año a partir de hoy, o desde que vence si todavía está vigente. */
export function extendPlan(currentUntil: string | null | undefined, cycle: BillingCycle, now = Date.now()) {
  const base = new Date(Math.max(now, currentUntil ? new Date(currentUntil).getTime() : 0))
  if (cycle === 'monthly') base.setMonth(base.getMonth() + 1)
  else base.setFullYear(base.getFullYear() + 1)
  return base.toISOString()
}

/** Primer momento del mes en Argentina (UTC-3), para contar los pedidos del mes. */
export function startOfMonthAR(now = Date.now()) {
  const ar = new Date(now - 3 * 3600_000)
  return new Date(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), 1, 3, 0, 0)).toISOString()
}

export type Payment = {
  id: string
  shopId: string
  cycle: BillingCycle
  amount: number
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  paidAt: string | null
  /** Hasta cuándo quedó Pro con este pago. */
  until: string | null
  /** 'mp' Mercado Pago, 'simulated' pago de prueba, 'code' código de regalo, 'referral' premio por invitar. */
  kind?: 'mp' | 'simulated' | 'code' | 'referral'
  /** En los premios por invitar: el otro local. */
  referral?: string
  code?: string
  months?: number | null
  /** Link al checkout de Mercado Pago (si corresponde). */
  checkoutUrl?: string | null
}

/** Código de regalo (un solo uso). `months: null` = Pro para siempre. */
export type GiftCode = {
  code: string
  months: number | null
  note: string
  createdAt: string
  usedAt: string | null
  usedByShop: string | null
  usedByShopName: string | null
  disabled: boolean
}

export type Billing = {
  plan: PlanId
  pro: boolean
  planUntil: string | null
  cycle: BillingCycle | null
  ordersThisMonth: number
  limit: number | null
  payments: Payment[]
  /** ¿El pago es con Mercado Pago? (si no, pago simulado). */
  mp: boolean
  /** Invitaciones: cuántos locales se sumaron con tu link y cuántos ya pagaron (te dieron el mes). */
  referrals: { joined: number; rewarded: number }
}

/** Meses de Pro que gana cada local cuando el invitado paga por primera vez. */
export const REFERRAL_MONTHS = 1

/** Resumen para el administrador del producto. */
export type AdminShopRow = {
  id: string
  name: string
  slug: string
  ownerEmail: string | null
  createdAt: string | null
  pro: boolean
  planUntil: string | null
  ordersThisMonth: number
  lastOrderAt: string | null
  referredBy: string | null
}
export type AdminOverview = {
  shops: AdminShopRow[]
  totals: {
    shops: number
    pro: number
    forever: number
    active: number
    newThisMonth: number
    mpThisMonth: number
    mpPaymentsThisMonth: number
    mpTotal: number
    referralsRewarded: number
  }
  payments: (Payment & { shopName: string })[]
}
