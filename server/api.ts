import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Db, Document } from 'mongodb'
import { DB_NAME, HttpError, fromDoc, fromDocs, getDb } from './db.js'
import { notifyShop, subscribeToken } from './realtime.js'
import { cleanSubscription, sendPush, vapidKeys, type StoredSub } from './push.js'
import { clearCookie, COOKIE, createToken, hashPassword, readToken, sessionCookie, verifyPassword } from './auth.js'
import { boardPromos, freezeLines, sandwichCount } from '../src/lib/pricing.js'
import { buildTemplate } from '../src/lib/template.js'
import { DEFAULT_SCHEDULE, cleanSchedule, isShopOpen } from '../src/lib/hours.js'
import { cleanGoogleReview, cleanInstagram } from '../src/lib/social.js'
import { cleanTv } from '../src/lib/tv.js'
import { CYCLE_LABEL, FOREVER, REFERRAL_MONTHS, type AdminOverview, type AdminShopRow, FREE_ORDER_LIMIT, PRICES, extendMonths, extendPlan, isPro, startOfMonthAR, type Billing, type BillingCycle, type GiftCode, type Payment } from '../src/lib/plans.js'
import { resetEmail, sendEmail, verifyEmail, welcomeEmail } from './email.js'
import { createPreference, getMpPayment, mpEnabled, type MpPayment } from './mercadopago.js'
import { ALLOWED_FROM, GROUP_HOURS, GROUP_MAX_ITEMS, statusConflict } from '../src/lib/types.js'
import type {
  Board, CartLine, Catalog, CatalogTable, Combo, Group, GroupItem, GroupOrder, KitchenInfo, Option, Order, OrderStatus, Preset, Product, Shop,
} from '../src/lib/types.js'

// ---------------------------------------------------------------------------
// Tipos de la "puerta" HTTP (la usan la función de Vercel y el servidor de desarrollo)

export type ApiRequest = {
  method: string
  /** Lo que viene después de /api/, ej. "public/catalog/don-tito" */
  route: string
  query: URLSearchParams
  body: unknown
  cookies: Record<string, string>
  /** true si es https (para marcar la cookie como Secure) */
  secure: boolean
  /** "https://dominio" desde donde vino el pedido (para armar links de vuelta). */
  origin?: string
}
export type ApiResponse = {
  status: number
  body?: unknown
  cookies?: string[]
  /** Respuesta binaria (imágenes). Si está, se manda tal cual en vez de JSON. */
  raw?: { contentType: string; data: Buffer; cacheControl?: string }
}

type Ctx = ApiRequest & { db: Db; params: string[] }
type Handler = (ctx: Ctx) => Promise<ApiResponse | unknown>

const json = (body: unknown, status = 200): ApiResponse => ({ status, body })
const isResponse = (x: unknown): x is ApiResponse =>
  !!x && typeof x === 'object' && 'status' in x && typeof (x as ApiResponse).status === 'number'

// ---------------------------------------------------------------------------
// Validación de lo que llega del navegador (nunca confiamos en el cliente)

const bad = (msg: string) => new HttpError(400, msg)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

function str(v: unknown, max: number, field: string, { optional = false } = {}): string {
  if (v === undefined || v === null) {
    if (optional) return ''
    throw bad(`Falta ${field}`)
  }
  if (typeof v !== 'string') throw bad(`${field} inválido`)
  const s = v.trim()
  if (s.length > max) throw bad(`${field} es demasiado largo`)
  return s
}
function num(v: unknown, min: number, max: number, field: string): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${field} inválido`)
  return n
}
const int = (v: unknown, min: number, max: number, field: string) => Math.round(num(v, min, max, field))
const bool = (v: unknown) => v === true
function ids(v: unknown, max: number, field: string): string[] {
  if (!Array.isArray(v) || v.length > max || v.some((x) => typeof x !== 'string' || x.length > 64)) throw bad(`${field} inválido`)
  return v as string[]
}
const id = (v: unknown) => str(v, 64, 'id')
const SLUG = /^[a-z0-9-]{3,40}$/
const COLOR = /^#[0-9a-fA-F]{6}$/

// ---------------------------------------------------------------------------
// Fechas: el "día" del local es el de Argentina (UTC-3, sin horario de verano)

function startOfTodayAR(now = Date.now()) {
  const ar = new Date(now - 3 * 3600_000)
  return new Date(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate(), 3, 0, 0)).toISOString()
}
const dayKeyAR = (now = Date.now()) => new Date(now - 3 * 3600_000).toISOString().slice(0, 10)

// ---------------------------------------------------------------------------
// Acceso a datos

/** Usamos ids de texto (UUID) en vez de ObjectId, igual que en la app. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDoc = { _id: string; [key: string]: any }
const col = (db: Db, name: string) => db.collection<AnyDoc>(name)
const TABLES: CatalogTable[] = ['groups', 'options', 'presets', 'products', 'combos']
const byPos = { sort: { position: 1 } } as const

async function catalogOf(db: Db, shop: Shop): Promise<Catalog> {
  const q = (t: CatalogTable) => col(db, t).find({ shopId: shop.id, hostToken: { $exists: false } }, byPos).toArray()
  const [groups, options, presets, products, combos] = await Promise.all(TABLES.map(q))
  return {
    shop,
    groups: fromDocs<Group>(groups),
    options: fromDocs<Option>(options),
    presets: fromDocs<Preset>(presets),
    products: fromDocs<Product>(products),
    combos: fromDocs<Combo>(combos),
  }
}

/** Lo que es de Pro. En el plan Gratis el cliente ve los valores por defecto (lo guardado vuelve al pasar a Pro). */
const DEFAULT_ACCENT = '#d9480f'
const DEFAULT_MINUTES = 4
const PRO_SHOP_FIELDS = ['accent', 'minutesPerSandwich', 'instagram', 'googleReviewUrl', 'schedule'] as const
const withPlanLimits = <T extends Shop>(s: T): T =>
  isPro(s) ? s : { ...s, pro: false, accent: DEFAULT_ACCENT, minutesPerSandwich: DEFAULT_MINUTES, instagram: '', googleReviewUrl: '', schedule: s.schedule ? { ...s.schedule, auto: false } : s.schedule }

const publicShop = (s: Shop & { ownerId?: string }): Shop => {
  const { ownerId: _o, ...rest } = s
  return { ...rest, plan: rest.plan ?? 'free', pro: isPro(rest) }
}

/** Aprueba un pago (una sola vez) y extiende el plan. Lo usan el pago simulado y Mercado Pago. */
async function approvePayment(db: Db, p: Payment, extra: Record<string, unknown> = {}): Promise<Payment> {
  const shopDoc = fromDoc<Shop>(await col(db, 'shops').findOne({ _id: p.shopId }))
  if (!shopDoc) throw new HttpError(404, 'No existe el local')
  const now = new Date().toISOString()
  const until = extendPlan(isPro(shopDoc) ? shopDoc.planUntil : null, p.cycle)
  const r = await col(db, 'payments').updateOne({ _id: p.id, status: 'pending' }, { $set: { status: 'approved', paidAt: now, until, ...extra } })
  if (!r.matchedCount) return fromDoc<Payment>(await col(db, 'payments').findOne({ _id: p.id }))!
  // Si ya es Pro para siempre, no se toca.
  if (shopDoc.planUntil !== FOREVER)
    await col(db, 'shops').updateOne({ _id: p.shopId }, { $set: { plan: 'pro', planUntil: until, planCycle: p.cycle } })
  await notifyShop(p.shopId, 'catalog')
  await rewardReferral(db, p.shopId).catch((e) => console.error('[referidos]', e))
  return { ...p, status: 'approved', paidAt: now, until }
}

/** Suma meses de Pro de regalo a un local (si no es Pro para siempre) y lo deja en su historial. */
async function giftMonths(db: Db, shopId: string, months: number, entry: Record<string, unknown>) {
  const shop = fromDoc<Shop & { ownerId: string }>(await col(db, 'shops').findOne({ _id: shopId }))
  if (!shop) return
  const now = new Date().toISOString()
  const until = shop.planUntil === FOREVER ? FOREVER : extendMonths(isPro(shop) ? shop.planUntil : null, months)
  if (shop.planUntil !== FOREVER) await col(db, 'shops').updateOne({ _id: shopId }, { $set: { plan: 'pro', planUntil: until } })
  await col(db, 'payments').insertOne({
    _id: randomUUID(), ownerId: shop.ownerId, shopId, cycle: 'monthly', amount: 0, status: 'approved',
    createdAt: now, paidAt: now, until, months, ...entry,
  })
  await notifyShop(shopId, 'catalog')
}

/**
 * Programa de referidos: la primera vez que un local invitado paga Pro,
 * él y el local que lo invitó ganan REFERRAL_MONTHS de Pro. Pasa una sola vez.
 */
async function rewardReferral(db: Db, shopId: string) {
  const now = new Date().toISOString()
  const r = await col(db, 'shops').updateOne(
    { _id: shopId, referredBy: { $exists: true, $ne: null }, referralRewardedAt: { $exists: false } },
    { $set: { referralRewardedAt: now } },
  )
  if (!r.modifiedCount) return
  const invited = await col(db, 'shops').findOne({ _id: shopId })
  const inviter = await col(db, 'shops').findOne({ _id: invited!.referredBy as string })
  if (!inviter) return
  await giftMonths(db, inviter._id as unknown as string, REFERRAL_MONTHS, { kind: 'referral', referral: invited!.name })
  await giftMonths(db, shopId, REFERRAL_MONTHS, { kind: 'referral', referral: inviter.name })
}

/** Aplica lo que dice Mercado Pago sobre un pago nuestro. */
async function applyMp(db: Db, mpPay: MpPayment): Promise<Payment | null> {
  const ref = mpPay.external_reference
  if (!ref) return null
  const p = fromDoc<Payment>(await col(db, 'payments').findOne({ _id: ref }))
  if (!p) return null
  if (p.status !== 'pending') return p
  const extra = { mpPaymentId: String(mpPay.id) }
  if (mpPay.status === 'approved') {
    // El monto y la moneda tienen que coincidir con lo que cobramos.
    if (mpPay.currency_id !== 'ARS' || Math.abs(mpPay.transaction_amount - p.amount) > 0.5) {
      console.error('[mp] monto no coincide', ref, mpPay.transaction_amount)
      return p
    }
    return approvePayment(db, p, extra)
  }
  if (['rejected', 'cancelled', 'refunded', 'charged_back'].includes(mpPay.status)) {
    const now = new Date().toISOString()
    await col(db, 'payments').updateOne({ _id: p.id, status: 'pending' }, { $set: { status: 'rejected', paidAt: now, ...extra } })
    return { ...p, status: 'rejected', paidAt: now }
  }
  return p // pending / in_process: todavía no
}

/** Único administrador del producto: es quien crea los códigos de regalo. */
const ADMIN_EMAIL = 'luciano.delapena@gmail.com'
async function isAdmin(ctx: Ctx) {
  const uid = readToken(ctx.cookies[COOKIE])
  if (!uid) return false
  const u = await col(ctx.db, 'users').findOne({ _id: uid })
  return !!u && String(u.email).trim().toLowerCase() === ADMIN_EMAIL
}
async function requireAdmin(ctx: Ctx) {
  if (!(await isAdmin(ctx))) throw new HttpError(403, 'Solo el administrador puede hacer esto')
}

/** Código fácil de dictar: sin 0/O ni 1/I/L. */
function newCode() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const pick = () => Array.from(randomBytes(4), (b) => abc[b % abc.length]).join('')
  return `SQ-${pick()}-${pick()}`
}

/** Pedidos del mes (para el límite del plan gratis). Los cancelados no cuentan. */
const ordersThisMonth = (db: Db, shopId: string) =>
  col(db, 'orders').countDocuments({ shopId, createdAt: { $gte: startOfMonthAR() }, status: { $ne: 'cancelled' } })

async function shopBySlug(db: Db, slug: string) {
  const s = fromDoc<Shop>(await col(db, 'shops').findOne({ slug }))
  if (!s) throw new HttpError(404, 'No existe el local')
  return publicShop(s)
}

async function orderById(db: Db, orderId: string) {
  const o = fromDoc<Order>(await col(db, 'orders').findOne({ _id: orderId }))
  if (!o) throw new HttpError(404, 'No existe el pedido')
  return o
}

// ---------- tokens de email (confirmar cuenta / cambiar contraseña) ----------

const AUTH_TOKENS = 'authTokens'
type AuthKind = 'verify' | 'reset'
const TOKEN_TTL: Record<AuthKind, number> = { verify: 48 * 3600_000, reset: 3600_000 }
const hashToken = (t: string) => createHash('sha256').update(t).digest('hex')
const siteOf = (ctx: Ctx) => ctx.origin || process.env.PUBLIC_URL || 'https://sangucheria.qr.lucianodelapena.com'

/** Crea un token de un solo uso. En la base queda solo su hash. Devuelve null si se pidió hace menos de 1 minuto. */
async function newAuthToken(db: Db, userId: string, kind: AuthKind): Promise<string | null> {
  const recent = await col(db, AUTH_TOKENS).findOne({ userId, kind, createdAt: { $gt: new Date(Date.now() - 60_000).toISOString() } })
  if (recent) return null
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  await col(db, AUTH_TOKENS).insertOne({
    _id: hashToken(token), userId, kind,
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + TOKEN_TTL[kind]).toISOString(), usedAt: null,
  })
  return token
}

/** Marca el token como usado (atómico) y devuelve su dueño, o tira error si no sirve. */
async function useAuthToken(db: Db, token: unknown, kind: AuthKind): Promise<string> {
  const t = typeof token === 'string' ? token.trim() : ''
  const msg = kind === 'verify' ? 'El link para confirmar no es válido o ya venció. Pedí uno nuevo desde el panel.' : 'El link para cambiar la contraseña no es válido o ya venció. Pedí uno nuevo.'
  if (!t || t.length > 100) throw bad(msg)
  const id = hashToken(t)
  const now = new Date().toISOString()
  const r = await col(db, AUTH_TOKENS).updateOne({ _id: id, kind, usedAt: null, expiresAt: { $gt: now } }, { $set: { usedAt: now } })
  if (!r.modifiedCount) throw bad(msg)
  const doc = await col(db, AUTH_TOKENS).findOne({ _id: id })
  return doc!.userId as string
}

async function sendVerification(ctx: Ctx, userId: string, email: string) {
  const token = await newAuthToken(ctx.db, userId, 'verify')
  if (!token) return false
  return sendEmail(verifyEmail(email, `${siteOf(ctx)}/verificar?token=${token}`))
}

// ---------- sesión / dueño ----------

function userIdOf(ctx: Ctx): string {
  const uid = readToken(ctx.cookies[COOKIE])
  if (!uid) throw new HttpError(401, 'Tenés que iniciar sesión')
  return uid
}

/** El local del usuario logueado. Si se pasa un id, verifica que sea suyo. */
async function myShop(ctx: Ctx, shopId?: string): Promise<Shop> {
  const uid = userIdOf(ctx)
  const s = fromDoc<Shop & { ownerId: string }>(
    await col(ctx.db, 'shops').findOne(shopId ? { _id: shopId, ownerId: uid } : { ownerId: uid }),
  )
  if (!s) throw new HttpError(shopId ? 403 : 404, shopId ? 'Ese local no es tuyo' : 'Todavía no creaste tu local')
  return publicShop(s)
}

// ---------- pedidos ----------

async function kitchenOf(db: Db, shop: Shop): Promise<KitchenInfo> {
  const since = startOfTodayAR()
  const [paid, done] = await Promise.all([
    col(db, 'orders').find({ shopId: shop.id, createdAt: { $gte: since }, status: 'paid' }).toArray(),
    col(db, 'orders')
      .find({ shopId: shop.id, createdAt: { $gte: since }, status: { $in: ['ready', 'delivered'] } }, { sort: { readyAt: -1 }, limit: 10 })
      .toArray(),
  ])
  return {
    minutesPerSandwich: isPro(shop) ? shop.minutesPerSandwich ?? DEFAULT_MINUTES : DEFAULT_MINUTES,
    paid: fromDocs<Order>(paid).filter((o) => o.paidAt).map((o) => ({ id: o.id, paidAt: o.paidAt!, sandwiches: sandwichCount(o.lines) })),
    done: fromDocs<Order>(done)
      .filter((o) => o.paidAt && o.readyAt)
      .map((o) => ({ paidAt: o.paidAt!, readyAt: o.readyAt!, sandwiches: sandwichCount(o.lines) })),
  }
}

/** Cambia el estado solo si el pedido sigue en el estado que leímos (evita pisarse con otro dispositivo). */
async function moveOrder(db: Db, order: Order, status: OrderStatus, extra: Record<string, unknown> = {}) {
  if (!ALLOWED_FROM[status].includes(order.status)) throw new HttpError(409, statusConflict(order.status))
  const stamp: Record<string, unknown> = {}
  if (status === 'delivered') stamp.deliveredAt = new Date().toISOString()
  if (status === 'cancelled') stamp.cancelledAt = new Date().toISOString()
  const r = await col(db, 'orders').updateOne({ _id: order.id, status: order.status }, { $set: { status, ...stamp, ...extra } })
  if (r.matchedCount === 0) {
    const now = await orderById(db, order.id)
    throw new HttpError(409, statusConflict(now.status))
  }
  await Promise.all([notifyShop(order.shopId), status === 'ready' ? pushReady(db, order) : null])
}

/** Notificación al celular del cliente: "Tu pedido está listo". */
async function pushReady(db: Db, order: Order) {
  const doc = await col(db, 'orders').findOne({ _id: order.id }, { projection: { pushSubs: 1 } })
  const subs = (doc?.pushSubs ?? []) as StoredSub[]
  if (!subs.length) return
  const shop = fromDoc<Shop>(await col(db, 'shops').findOne({ _id: order.shopId }))
  if (!shop) return
  const gone = await sendPush(db, subs, {
    title: `¡Tu pedido #${order.number} está listo!`,
    body: `Retiralo en el mostrador de ${shop.name}, ${order.customerName}.`,
    url: `/p/${shop.slug}/pedido/${order.id}`,
    tag: `pedido-${order.id}`,
    vibrate: shop.clientVibrate !== false,
    silent: shop.clientSound === false && shop.clientVibrate === false,
  })
  if (gone.length) await col(db, 'orders').updateOne({ _id: order.id }, { $set: { pushSubs: subs.filter((s) => !gone.includes(s.endpoint)) } })
}

/** Saca del navegador solo los campos que esperamos de cada línea del carrito. */
function cleanLines(v: unknown, max = 30): CartLine[] {
  if (!Array.isArray(v) || v.length === 0) throw bad('El pedido está vacío')
  if (v.length > max) throw bad('Demasiados productos')
  return v.map((raw): CartLine => {
    const l = obj(raw)
    const whoName = typeof l.who === 'string' ? str(l.who, 40, 'nombre', { optional: true }) : ''
    const who = whoName ? { who: whoName } : {}
    if (l.type === 'sandwich')
      return { type: 'sandwich', key: '', presetId: l.presetId ? id(l.presetId) : null, optionIds: [...new Set(ids(l.optionIds, 40, 'ingredientes'))], ...who }
    if (l.type === 'combo') return { type: 'combo', key: '', comboId: id(l.comboId), ...who }
    if (l.type === 'product') return { type: 'product', key: '', productId: id(l.productId), qty: int(l.qty, 1, 20, 'cantidad'), ...who }
    throw bad('Línea inválida')
  })
}

/** Crea el pedido: valida, calcula el precio con el catálogo actual y le da número. */
async function placeOrder(db: Db, shop: Shop, customerName: string, note: string, lines: CartLine[]): Promise<Order> {
  if (!isShopOpen(shop)) throw bad('El local está cerrado')
  // Plan gratis: hasta FREE_ORDER_LIMIT pedidos por mes.
  if (!isPro(shop) && (await ordersThisMonth(db, shop.id)) >= FREE_ORDER_LIMIT)
    throw new HttpError(403, 'Este local llegó al límite de pedidos por QR de este mes. Podés pedir directamente en la caja.')
  // Antispam básico: no más de 30 pedidos sin pagar por local en 15 minutos.
  const recent = await col(db, 'orders').countDocuments({
    shopId: shop.id, status: 'pending', createdAt: { $gt: new Date(Date.now() - 15 * 60_000).toISOString() },
  })
  if (recent >= 30) throw new HttpError(429, 'Hay muchos pedidos sin pagar. Probá en unos minutos.')

  // El precio lo calcula el servidor con el catálogo actual (valida reglas y stock).
  let frozen
  try {
    frozen = freezeLines(await catalogOf(db, shop), lines)
  } catch (e) {
    throw bad((e as Error).message)
  }

  // Número correlativo del día, atómico aunque entren dos pedidos a la vez.
  const counter = await col(db, 'counters').findOneAndUpdate(
    { _id: `${shop.id}:${dayKeyAR()}`, shopId: shop.id },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  )
  const order: Order = {
    id: randomUUID(), shopId: shop.id, number: (counter?.seq as number) ?? 1, customerName, note,
    lines: frozen.lines, total: frozen.total, status: 'pending', createdAt: new Date().toISOString(),
    paidAt: null, readyAt: null, rating: null, ratingTags: [], ratingComment: '', ratedAt: null,
  }
  const { id: _id, ...rest } = order
  await col(db, 'orders').insertOne({ _id, ...rest })
  await notifyShop(shop.id)
  return order
}

// ---------- pedidos de grupo ----------

/** Pedidos de grupo: colección propia (¡no confundir con `groups`, los pasos del armado!). */
const GROUP_ORDERS = 'groupOrders'

type GroupDoc = Omit<GroupOrder, 'id' | 'status'> & { _id: string; status: 'open' | 'sending' | 'sent' | 'cancelled'; hostToken: string; v: number }

async function groupDoc(db: Db, groupId: string) {
  const g = (await col(db, GROUP_ORDERS).findOne({ _id: groupId })) as unknown as GroupDoc | null
  if (!g) throw new HttpError(404, 'No existe ese pedido de grupo')
  return g
}

/** Lo que ve cualquiera con el link (sin el token del organizador). */
function publicGroup(g: GroupDoc): GroupOrder {
  const expired = g.status === 'open' && g.expiresAt < new Date().toISOString()
  const status = expired ? 'expired' : g.status === 'sending' ? 'open' : g.status
  return { id: g._id, shopId: g.shopId, slug: g.slug, hostName: g.hostName, status, orderId: g.orderId, createdAt: g.createdAt, expiresAt: g.expiresAt, items: g.items }
}

function openGroup(g: GroupDoc) {
  const pg = publicGroup(g)
  if (pg.status === 'expired') throw new HttpError(409, 'Este pedido de grupo venció. Armen uno nuevo.')
  if (pg.status === 'sent') throw new HttpError(409, 'Este pedido ya se envió.')
  if (pg.status === 'cancelled') throw new HttpError(409, 'El organizador canceló este pedido de grupo.')
  if (g.status === 'sending') throw new HttpError(409, 'El pedido se está enviando.')
}

/** Cambia los ítems sin pisar lo que sumó otro al mismo tiempo (reintenta si cambió). */
async function updateGroupItems(db: Db, groupId: string, fn: (g: GroupDoc) => GroupItem[]) {
  for (let i = 0; i < 6; i++) {
    const g = await groupDoc(db, groupId)
    openGroup(g)
    const items = fn(g)
    const r = await col(db, GROUP_ORDERS).updateOne({ _id: groupId, v: g.v, status: 'open' }, { $set: { items, v: g.v + 1 } })
    if (r.matchedCount) return
  }
  throw new HttpError(409, 'Hay mucho movimiento, probá de nuevo')
}

// ---------- catálogo: lo que se puede guardar de cada tabla ----------

function cleanItem(table: CatalogTable, raw: Record<string, unknown>, shopId: string, itemId: string) {
  const base = { _id: itemId, shopId, position: int(raw.position ?? 0, 0, 10_000, 'posición') }
  switch (table) {
    case 'groups':
      return { ...base, name: str(raw.name, 60, 'nombre'), minSelect: int(raw.minSelect, 0, 20, 'mínimo'), maxSelect: int(raw.maxSelect, 0, 20, 'máximo') }
    case 'options':
      return { ...base, groupId: id(raw.groupId), name: str(raw.name, 60, 'nombre'), price: num(raw.price, 0, 10_000_000, 'precio'), available: bool(raw.available) }
    case 'presets':
      return { ...base, name: str(raw.name, 60, 'nombre'), description: str(raw.description, 200, 'descripción', { optional: true }), optionIds: ids(raw.optionIds, 40, 'ingredientes'), available: bool(raw.available) }
    case 'products':
      return { ...base, name: str(raw.name, 60, 'nombre'), price: num(raw.price, 0, 10_000_000, 'precio'), available: bool(raw.available) }
    case 'combos':
      return {
        ...base, name: str(raw.name, 60, 'nombre'), description: str(raw.description, 200, 'descripción', { optional: true }),
        presetId: id(raw.presetId), productIds: ids(raw.productIds, 10, 'acompañamientos'),
        price: num(raw.price, 0, 10_000_000, 'precio'), available: bool(raw.available),
      }
  }
}

/** Las referencias (grupo de un ingrediente, sánguche de un combo) tienen que ser del mismo local. */
async function checkRefs(db: Db, table: CatalogTable, item: Record<string, unknown>, shopId: string) {
  const owns = async (c: string, ids: string[]) =>
    ids.length === 0 || (await col(db, c).countDocuments({ _id: { $in: ids }, shopId })) === new Set(ids).size
  const ok =
    table === 'options' ? await owns('groups', [item.groupId as string])
    : table === 'presets' ? await owns('options', item.optionIds as string[])
    : table === 'combos' ? (await owns('presets', [item.presetId as string])) && (await owns('products', item.productIds as string[]))
    : true
  if (!ok) throw bad('Referencia inválida')
}

function cleanShopPatch(raw: Record<string, unknown>) {
  const p: Record<string, unknown> = {}
  if ('name' in raw) p.name = str(raw.name, 80, 'nombre')
  if ('slug' in raw) {
    p.slug = str(raw.slug, 40, 'link')
    if (!SLUG.test(p.slug as string)) throw bad('El link tiene que tener entre 3 y 40 letras, números o guiones')
  }
  if ('tagline' in raw) p.tagline = str(raw.tagline, 120, 'bajada', { optional: true })
  if ('accent' in raw) {
    p.accent = str(raw.accent, 7, 'color')
    if (!COLOR.test(p.accent as string)) throw bad('Color inválido')
  }
  if ('basePrice' in raw) p.basePrice = num(raw.basePrice, 0, 10_000_000, 'precio base')
  if ('isOpen' in raw) p.isOpen = bool(raw.isOpen)
  if ('closedMessage' in raw) p.closedMessage = str(raw.closedMessage, 200, 'mensaje', { optional: true })
  if ('minutesPerSandwich' in raw) p.minutesPerSandwich = int(raw.minutesPerSandwich, 1, 60, 'minutos por sánguche')
  if ('instagram' in raw) {
    const ig = cleanInstagram(str(raw.instagram, 120, 'Instagram', { optional: true }))
    if (ig === null) throw bad('El usuario de Instagram no es válido')
    p.instagram = ig
  }
  if ('googleReviewUrl' in raw) {
    const g = cleanGoogleReview(str(raw.googleReviewUrl, 500, 'link de Google', { optional: true }))
    if (g === null) throw bad('El link de reseñas tiene que ser un link de Google (https://g.page/…)')
    p.googleReviewUrl = g
  }
  if ('tv' in raw) p.tv = cleanTv(raw.tv)
  if ('muted' in raw) p.muted = bool(raw.muted)
  if ('clientSound' in raw) p.clientSound = bool(raw.clientSound)
  if ('clientVibrate' in raw) p.clientVibrate = bool(raw.clientVibrate)
  if ('schedule' in raw) {
    try {
      p.schedule = cleanSchedule(raw.schedule)
    } catch (e) {
      throw bad((e as Error).message)
    }
  }
  return p
}

const duplicateKey = (e: unknown) => (e as { code?: number })?.code === 11000

/** Crea el local de un usuario con la plantilla de fiambres (después se edita desde el panel). */
async function createShopFor(db: Db, uid: string, rawName: unknown, rawSlug: unknown, referredBy: string | null = null): Promise<Shop> {
  const patch = cleanShopPatch({ name: rawName, slug: rawSlug })
  if (!patch.name) throw bad('Poné el nombre del local')
  const shop: Shop = {
    id: randomUUID(), slug: patch.slug as string, name: patch.name as string, tagline: '', accent: '#d9480f',
    basePrice: 3500, isOpen: false, closedMessage: '', minutesPerSandwich: 4, schedule: DEFAULT_SCHEDULE, plan: 'free', planUntil: null,
  }
  try {
    const { id: _id, ...rest } = shop
    await col(db, 'shops').insertOne({ _id, ownerId: uid, ...rest, createdAt: new Date().toISOString(), ...(referredBy ? { referredBy } : {}) })
  } catch (e) {
    if (duplicateKey(e)) throw new HttpError(409, 'Ese link ya está en uso, probá con otro.')
    throw e
  }
  const t = buildTemplate(shop.id, randomUUID)
  await Promise.all(
    TABLES.map((table) => {
      const docs = (t[table] as { id: string }[]).map(({ id: _id, ...rest }) => ({ _id, ...rest }))
      return docs.length ? col(db, table).insertMany(docs) : null
    }),
  )
  return shop
}

/** Borra un local con todo lo que tiene: catálogo, pedidos y contadores. */
async function deleteShopData(db: Db, shopId: string) {
  await Promise.all([...TABLES, 'orders', 'counters', 'images', GROUP_ORDERS, 'payments'].map((c) => col(db, c).deleteMany({ shopId })))
  await col(db, 'shops').deleteOne({ _id: shopId })
}

// ---------------------------------------------------------------------------
// Rutas

const routes: [string, RegExp, Handler][] = [
  ['GET', /^health$/, async () => ({ ok: true, db: DB_NAME })],

  // ----- sesión -----
  ['GET', /^auth\/session$/, async (ctx) => {
    const uid = readToken(ctx.cookies[COOKIE])
    if (!uid) return null
    const u = await col(ctx.db, 'users').findOne({ _id: uid })
    return u ? { userId: uid, email: u.email, emailVerified: u.emailVerified !== false } : null
  }],
  ['POST', /^auth\/signup$/, async (ctx) => {
    if (process.env.ALLOW_SIGNUP === 'false') throw new HttpError(403, 'Por ahora no se pueden crear cuentas nuevas.')
    const b = obj(ctx.body)
    const email = str(b.email, 120, 'email').toLowerCase()
    const password = str(b.password, 200, 'contraseña')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email inválido')
    if (password.length < 8) throw bad('La contraseña tiene que tener al menos 8 caracteres')

    // Si viene el local (nombre + link), se crea todo junto: revisamos antes que el link esté libre.
    const withShop = b.shopName !== undefined || b.slug !== undefined
    if (withShop) {
      cleanShopPatch({ name: b.shopName, slug: b.slug })
      if (await col(ctx.db, 'shops').findOne({ slug: b.slug as string })) throw new HttpError(409, 'Ese link ya está en uso, probá con otro.')
    }
    if (await col(ctx.db, 'users').findOne({ email })) throw new HttpError(409, 'Ya existe una cuenta con ese email. Iniciá sesión.')

    const uid = randomUUID()
    try {
      await col(ctx.db, 'users').insertOne({ _id: uid, email, passwordHash: await hashPassword(password), emailVerified: false, createdAt: new Date().toISOString() })
    } catch (e) {
      if (duplicateKey(e)) throw new HttpError(409, 'Ya existe una cuenta con ese email. Iniciá sesión.')
      throw e
    }
    if (withShop) {
      try {
        // Invitación: ?ref=<link del local que invitó>
        const ref = typeof b.ref === 'string' ? b.ref.trim().toLowerCase().slice(0, 60) : ''
        const inviter = ref ? await col(ctx.db, 'shops').findOne({ slug: ref }) : null
        await createShopFor(ctx.db, uid, b.shopName, b.slug, inviter ? (inviter._id as unknown as string) : null)
      } catch (e) {
        await col(ctx.db, 'users').deleteOne({ _id: uid }) // que no quede una cuenta a medias
        throw e
      }
    }
    await sendVerification(ctx, uid, email).catch((e) => console.error('verificación', e))
    return { status: 200, body: { userId: uid, email }, cookies: [sessionCookie(createToken(uid), ctx.secure)] }
  }],
  ['POST', /^auth\/login$/, async (ctx) => {
    const b = obj(ctx.body)
    const email = str(b.email, 120, 'email').toLowerCase()
    const password = str(b.password, 200, 'contraseña')
    const u = await col(ctx.db, 'users').findOne({ email })
    if (!u || !(await verifyPassword(password, u.passwordHash as string))) throw new HttpError(401, 'Email o contraseña incorrectos')
    return { status: 200, body: { userId: u._id, email }, cookies: [sessionCookie(createToken(u._id as unknown as string), ctx.secure)] }
  }],
  ['POST', /^auth\/verify$/, async (ctx) => {
    const uid = await useAuthToken(ctx.db, obj(ctx.body).token, 'verify')
    const u = await col(ctx.db, 'users').findOne({ _id: uid })
    if (!u) throw bad('Esa cuenta ya no existe.')
    const first = (await col(ctx.db, 'users').updateOne({ _id: uid, emailVerified: { $ne: true } }, { $set: { emailVerified: true, verifiedAt: new Date().toISOString() } })).modifiedCount > 0
    if (first) {
      const shop = await col(ctx.db, 'shops').findOne({ ownerId: uid })
      const site = siteOf(ctx)
      await sendEmail(welcomeEmail(u.email as string, {
        panelUrl: `${site}/admin`,
        shopName: shop?.name as string | undefined,
        menuUrl: shop ? `${site}/p/${shop.slug}` : undefined,
      })).catch(() => {})
    }
    return { email: u.email }
  }],
  ['POST', /^auth\/resend-verification$/, async (ctx) => {
    const uid = userIdOf(ctx)
    const u = await col(ctx.db, 'users').findOne({ _id: uid })
    if (!u) throw new HttpError(401, 'Tenés que iniciar sesión')
    if (u.emailVerified !== false) return { ok: true, already: true }
    const sent = await sendVerification(ctx, uid, u.email as string)
    if (!sent && (await col(ctx.db, AUTH_TOKENS).findOne({ userId: uid, kind: 'verify', createdAt: { $gt: new Date(Date.now() - 60_000).toISOString() } })))
      throw new HttpError(429, 'Ya te lo mandamos recién. Esperá un minuto y probá de nuevo.')
    return { ok: true }
  }],
  ['POST', /^auth\/forgot$/, async (ctx) => {
    const email = str(obj(ctx.body).email, 120, 'email').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email inválido')
    const u = await col(ctx.db, 'users').findOne({ email })
    if (u) {
      const token = await newAuthToken(ctx.db, u._id as unknown as string, 'reset')
      if (token) await sendEmail(resetEmail(email, `${siteOf(ctx)}/restablecer?token=${token}`))
    }
    // Siempre la misma respuesta: no revelamos qué emails tienen cuenta.
    return { ok: true }
  }],
  ['POST', /^auth\/reset$/, async (ctx) => {
    const b = obj(ctx.body)
    const password = str(b.password, 200, 'contraseña')
    if (password.length < 8) throw bad('La contraseña tiene que tener al menos 8 caracteres')
    const uid = await useAuthToken(ctx.db, b.token, 'reset')
    const u = await col(ctx.db, 'users').findOne({ _id: uid })
    if (!u) throw bad('Esa cuenta ya no existe.')
    // Cambiar la contraseña desde el email también prueba que el email es suyo.
    await col(ctx.db, 'users').updateOne({ _id: uid }, { $set: { passwordHash: await hashPassword(password), emailVerified: true, passwordChangedAt: new Date().toISOString() } })
    await col(ctx.db, AUTH_TOKENS).deleteMany({ userId: uid, kind: 'reset' })
    return { status: 200, body: { userId: uid, email: u.email }, cookies: [sessionCookie(createToken(uid), ctx.secure)] }
  }],
  ['POST', /^auth\/delete-account$/, async (ctx) => {
    const uid = userIdOf(ctx)
    const password = str(obj(ctx.body).password, 200, 'contraseña')
    const u = await col(ctx.db, 'users').findOne({ _id: uid })
    if (!u) throw new HttpError(401, 'Tenés que iniciar sesión')
    if (!(await verifyPassword(password, u.passwordHash as string))) throw new HttpError(401, 'La contraseña no es correcta')
    for (const s of await col(ctx.db, 'shops').find({ ownerId: uid }).toArray()) await deleteShopData(ctx.db, s._id)
    await col(ctx.db, AUTH_TOKENS).deleteMany({ userId: uid })
    await col(ctx.db, 'users').deleteOne({ _id: uid })
    return { status: 200, body: { ok: true }, cookies: [clearCookie(ctx.secure)] }
  }],
  ['POST', /^auth\/logout$/, async (ctx) => ({ status: 200, body: { ok: true }, cookies: [clearCookie(ctx.secure)] })],

  // ----- local del dueño -----
  ['GET', /^my\/shop$/, async (ctx) => {
    const uid = userIdOf(ctx)
    const s = fromDoc<Shop & { ownerId: string }>(await col(ctx.db, 'shops').findOne({ ownerId: uid }))
    if (!s) return null
    // El local del administrador es siempre Pro (para siempre).
    if (s.planUntil !== FOREVER && (await isAdmin(ctx))) {
      await col(ctx.db, 'shops').updateOne({ _id: s.id }, { $set: { plan: 'pro', planUntil: FOREVER, planCycle: null } })
      Object.assign(s, { plan: 'pro', planUntil: FOREVER, planCycle: null })
      await notifyShop(s.id, 'catalog')
    }
    return publicShop(s)
  }],
  ['POST', /^shops$/, async (ctx) => {
    const uid = userIdOf(ctx)
    if (await col(ctx.db, 'shops').findOne({ ownerId: uid })) throw new HttpError(409, 'Ya tenés un local')
    const b = obj(ctx.body)
    return createShopFor(ctx.db, uid, b.name, b.slug)
  }],
  ['PATCH', /^shops\/([^/]+)$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    const patch = cleanShopPatch(obj(ctx.body))
    // Color, minutos por sánguche, redes y horario automático son de Pro: en Gratis no se guardan.
    if (!isPro(shop)) for (const k of PRO_SHOP_FIELDS) delete patch[k]
    try {
      await col(ctx.db, 'shops').updateOne({ _id: shop.id }, { $set: patch })
    } catch (e) {
      if (duplicateKey(e)) throw new HttpError(409, 'Ese link ya está en uso.')
      throw e
    }
    await notifyShop(shop.id, 'catalog')
    return { ok: true }
  }],
  // ----- plan y pagos (de prueba: no se cobra nada) -----
  ['GET', /^billing\/([^/]+)$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    const payments = fromDocs<Payment>(await col(ctx.db, 'payments').find({ shopId: shop.id }, { sort: { createdAt: -1 }, limit: 20 }).toArray())
    const pro = isPro(shop)
    const billing: Billing = {
      plan: pro ? 'pro' : 'free', pro, planUntil: shop.planUntil ?? null, cycle: shop.planCycle ?? null,
      ordersThisMonth: await ordersThisMonth(ctx.db, shop.id), limit: pro ? null : FREE_ORDER_LIMIT,
      payments: payments.filter((p) => p.status !== 'pending'),
      mp: mpEnabled(),
      referrals: {
        joined: await col(ctx.db, 'shops').countDocuments({ referredBy: shop.id }),
        rewarded: await col(ctx.db, 'shops').countDocuments({ referredBy: shop.id, referralRewardedAt: { $exists: true } }),
      },
    }
    return billing
  }],
  ['POST', /^billing\/([^/]+)\/checkout$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    const cycle = obj(ctx.body).cycle as BillingCycle
    if (!(cycle in PRICES)) throw bad('Elegí mensual o anual')
    const payment: Payment = {
      id: randomUUID(), shopId: shop.id, cycle, amount: PRICES[cycle], status: 'pending',
      createdAt: new Date().toISOString(), paidAt: null, until: null,
    }
    const uid = userIdOf(ctx)
    let checkoutUrl: string | null = null
    if (mpEnabled()) {
      const origin = ctx.origin ?? 'https://sangucheria.qr.lucianodelapena.com'
      const user = await col(ctx.db, 'users').findOne({ _id: uid })
      try {
        const pref = await createPreference({
          paymentId: payment.id,
          title: `Sanguchería QR · Plan Pro ${CYCLE_LABEL[cycle]}`,
          amount: payment.amount,
          returnUrl: `${origin}/admin/pago/${payment.id}`,
          notificationUrl: `${origin}/api/billing/mp/webhook`,
          email: (user?.email as string) ?? null,
        })
        checkoutUrl = pref.url
      } catch (e) {
        console.error('[mp] no se pudo crear el pago', e)
        throw new HttpError(502, 'No pudimos conectar con Mercado Pago. Probá de nuevo en un rato.')
      }
    }
    const { id: _id, ...rest } = payment
    await col(ctx.db, 'payments').insertOne({ _id, ownerId: uid, ...rest, kind: mpEnabled() ? 'mp' : 'simulated', checkoutUrl })
    return { id: payment.id, checkoutUrl }
  }],
  // Al volver de Mercado Pago: confirmamos consultando a Mercado Pago (no al navegador).
  ['POST', /^billing\/payments\/([^/]+)\/mp-confirm$/, async (ctx) => {
    const uid = userIdOf(ctx)
    const p = fromDoc<Payment>(await col(ctx.db, 'payments').findOne({ _id: id(ctx.params[0]), ownerId: uid }))
    if (!p) throw new HttpError(404, 'No existe ese pago')
    const mpId = str(obj(ctx.body).mpPaymentId, 40, 'pago', { optional: true })
    if (!mpId || !/^\d+$/.test(mpId) || p.status !== 'pending') return p
    const mpPay = await getMpPayment(mpId).catch(() => null)
    if (!mpPay || mpPay.external_reference !== p.id) return p
    return (await applyMp(ctx.db, mpPay)) ?? p
  }],
  // Aviso de Mercado Pago (webhook). Igual consultamos el pago con nuestra clave.
  ['POST', /^billing\/mp\/webhook$/, async (ctx) => {
    const b = (ctx.body ?? {}) as { type?: string; topic?: string; data?: { id?: string | number } }
    const mpId = String(b.data?.id ?? ctx.query.get('data.id') ?? ctx.query.get('id') ?? '')
    const type = b.type ?? b.topic ?? ctx.query.get('type') ?? ctx.query.get('topic')
    if (type === 'payment' && /^\d+$/.test(mpId) && mpEnabled()) {
      const mpPay = await getMpPayment(mpId).catch(() => null)
      if (mpPay) await applyMp(ctx.db, mpPay)
    }
    return { ok: true }
  }],
  ['GET', /^billing\/payments\/([^/]+)$/, async (ctx) => {
    const uid = userIdOf(ctx)
    const p = fromDoc<Payment>(await col(ctx.db, 'payments').findOne({ _id: id(ctx.params[0]), ownerId: uid }))
    if (!p) throw new HttpError(404, 'No existe ese pago')
    return p
  }],
  ['POST', /^billing\/payments\/([^/]+)\/simulate$/, async (ctx) => {
    const uid = userIdOf(ctx)
    const paymentId = id(ctx.params[0])
    const result = obj(ctx.body).result
    if (result !== 'approved' && result !== 'rejected') throw bad('Resultado inválido')
    const p = fromDoc<Payment & { kind?: string }>(await col(ctx.db, 'payments').findOne({ _id: paymentId, ownerId: uid }))
    if (!p) throw new HttpError(404, 'No existe ese pago')
    if (p.kind === 'mp') throw new HttpError(409, 'Este pago se hace con Mercado Pago')
    if (p.status !== 'pending') return p // ya resuelto (doble toque)
    await myShop(ctx, p.shopId)
    if (result === 'rejected') {
      const now = new Date().toISOString()
      await col(ctx.db, 'payments').updateOne({ _id: paymentId, status: 'pending' }, { $set: { status: 'rejected', paidAt: now } })
      return { ...p, status: 'rejected', paidAt: now }
    }
    return approvePayment(ctx.db, p)
  }],

  // ----- códigos de regalo -----
  ['POST', /^billing\/([^/]+)\/redeem$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    const code = str(obj(ctx.body).code, 30, 'código').toUpperCase().replace(/\s+/g, '')
    if (!code) throw bad('Escribí el código')
    const now = new Date().toISOString()
    // Se marca como usado de forma atómica: sirve una sola vez.
    const r = await col(ctx.db, 'giftCodes').updateOne(
      { _id: code, usedAt: null, disabled: { $ne: true } },
      { $set: { usedAt: now, usedByShop: shop.id, usedByShopName: shop.name } },
    )
    if (!r.matchedCount) throw bad('Ese código no existe o ya fue usado')
    const g = (await col(ctx.db, 'giftCodes').findOne({ _id: code })) as unknown as { months: number | null }
    const forever = g.months === null
    const until = forever ? FOREVER : extendMonths(isPro(shop) ? shop.planUntil : null, g.months!)
    if (shop.planUntil !== FOREVER) await col(ctx.db, 'shops').updateOne({ _id: shop.id }, { $set: { plan: 'pro', planUntil: until, planCycle: null } })
    const entry = {
      _id: randomUUID(), ownerId: userIdOf(ctx), shopId: shop.id, cycle: 'monthly', amount: 0, status: 'approved',
      createdAt: now, paidAt: now, until, kind: 'code', code, months: g.months,
    }
    await col(ctx.db, 'payments').insertOne(entry)
    await notifyShop(shop.id, 'catalog')
    return { until, forever, months: g.months }
  }],
  ['GET', /^admin\/me$/, async (ctx) => ({ admin: await isAdmin(ctx) })],
  ['GET', /^admin\/overview$/, async (ctx) => {
    await requireAdmin(ctx)
    const monthStart = startOfMonthAR()
    const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString()
    const since = monthStart < weekAgo ? monthStart : weekAgo
    const [shops, users, orders, payments] = await Promise.all([
      col(ctx.db, 'shops').find({}, { limit: 2000 }).toArray(),
      col(ctx.db, 'users').find({}, { limit: 5000, projection: { email: 1, createdAt: 1 } }).toArray(),
      col(ctx.db, 'orders').find({ createdAt: { $gte: since } }, { projection: { shopId: 1, createdAt: 1, status: 1 } }).toArray(),
      col(ctx.db, 'payments').find({ status: 'approved' }, { sort: { paidAt: -1 }, limit: 2000 }).toArray(),
    ])
    const userById = new Map(users.map((u) => [u._id as unknown as string, u]))
    const nameById = new Map(shops.map((s) => [s._id as unknown as string, s.name as string]))
    const month = new Map<string, number>()
    const last = new Map<string, string>()
    for (const o of orders) {
      if (o.status === 'cancelled') continue
      const sid = o.shopId as string, at = o.createdAt as string
      if (at >= monthStart) month.set(sid, (month.get(sid) ?? 0) + 1)
      if (!last.has(sid) || at > last.get(sid)!) last.set(sid, at)
    }
    const rows: AdminShopRow[] = shops.map((s) => {
      const sid = s._id as unknown as string
      const owner = userById.get(s.ownerId as string)
      return {
        id: sid, name: s.name as string, slug: s.slug as string,
        ownerEmail: (owner?.email as string) ?? null,
        createdAt: ((s.createdAt ?? owner?.createdAt) as string) ?? null,
        pro: isPro(fromDoc<Shop>(s)!), planUntil: (s.planUntil as string) ?? null,
        ordersThisMonth: month.get(sid) ?? 0, lastOrderAt: last.get(sid) ?? null,
        referredBy: s.referredBy ? nameById.get(s.referredBy as string) ?? null : null,
      }
    }).sort((a, b) => b.ordersThisMonth - a.ordersThisMonth || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    const mp = payments.filter((p) => p.kind === 'mp')
    const mpMonth = mp.filter((p) => (p.paidAt as string) >= monthStart)
    const overview: AdminOverview = {
      shops: rows,
      totals: {
        shops: rows.length,
        pro: rows.filter((r) => r.pro).length,
        forever: rows.filter((r) => r.planUntil === FOREVER).length,
        active: rows.filter((r) => r.lastOrderAt && r.lastOrderAt >= weekAgo).length,
        newThisMonth: rows.filter((r) => r.createdAt && r.createdAt >= monthStart).length,
        mpThisMonth: mpMonth.reduce((t, p) => t + (p.amount as number), 0),
        mpPaymentsThisMonth: mpMonth.length,
        mpTotal: mp.reduce((t, p) => t + (p.amount as number), 0),
        referralsRewarded: shops.filter((s) => s.referralRewardedAt).length,
      },
      payments: payments.slice(0, 30).map((p) => ({ ...fromDoc<Payment>(p)!, shopName: nameById.get(p.shopId as string) ?? 'Local borrado' })),
    }
    return overview
  }],
  ['GET', /^admin\/codes$/, async (ctx) => {
    await requireAdmin(ctx)
    const docs = await col(ctx.db, 'giftCodes').find({}, { sort: { createdAt: -1 }, limit: 500 }).toArray()
    return docs.map((d) => ({ code: d._id, ...d, _id: undefined })) as unknown as GiftCode[]
  }],
  ['POST', /^admin\/codes$/, async (ctx) => {
    await requireAdmin(ctx)
    const b = obj(ctx.body)
    const months = b.months === null ? null : int(b.months, 1, 24, 'meses')
    const count = int(b.count ?? 1, 1, 50, 'cantidad')
    const note = str(b.note, 80, 'nota', { optional: true })
    const uid = userIdOf(ctx)
    const created: string[] = []
    while (created.length < count) {
      const code = newCode()
      try {
        await col(ctx.db, 'giftCodes').insertOne({ _id: code, months, note, createdAt: new Date().toISOString(), createdBy: uid, usedAt: null, usedByShop: null, usedByShopName: null, disabled: false })
        created.push(code)
      } catch (e) {
        if (!duplicateKey(e)) throw e
      }
    }
    return { codes: created }
  }],
  ['POST', /^admin\/codes\/([^/]+)\/disable$/, async (ctx) => {
    await requireAdmin(ctx)
    const r = await col(ctx.db, 'giftCodes').updateOne({ _id: str(ctx.params[0], 30, 'código'), usedAt: null }, { $set: { disabled: true } })
    if (!r.matchedCount) throw bad('Ese código ya fue usado o no existe')
    return { ok: true }
  }],

  // ----- logo del local -----
  ['POST', /^shops\/([^/]+)\/logo$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    const dataUrl = str(obj(ctx.body).dataUrl, 2_000_000, 'imagen')
    const m = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/)
    if (!m) throw bad('La imagen tiene que ser PNG, JPG o WebP')
    const data = Buffer.from(m[2], 'base64')
    if (data.length > 1_000_000) throw bad('La imagen es muy pesada (máximo 1 MB)')
    await col(ctx.db, 'images').replaceOne(
      { _id: `${shop.id}:logo` },
      { _id: `${shop.id}:logo`, shopId: shop.id, mime: m[1], data: m[2], updatedAt: new Date().toISOString() },
      { upsert: true },
    )
    // La versión en la URL hace que el navegador no use la imagen vieja.
    const logoUrl = `/api/public/logo/${shop.id}?v=${Date.now().toString(36)}`
    await col(ctx.db, 'shops').updateOne({ _id: shop.id }, { $set: { logoUrl } })
    await notifyShop(shop.id, 'catalog')
    return { logoUrl }
  }],
  ['DELETE', /^shops\/([^/]+)\/logo$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    await col(ctx.db, 'images').deleteOne({ _id: `${shop.id}:logo` })
    await col(ctx.db, 'shops').updateOne({ _id: shop.id }, { $set: { logoUrl: null } })
    await notifyShop(shop.id, 'catalog')
    return { ok: true }
  }],
  ['GET', /^public\/logo\/([^/]+)$/, async (ctx) => {
    const img = await col(ctx.db, 'images').findOne({ _id: `${id(ctx.params[0])}:logo` })
    if (!img) throw new HttpError(404, 'No hay logo')
    return {
      status: 200,
      raw: { contentType: img.mime as string, data: Buffer.from(img.data as string, 'base64'), cacheControl: 'public, max-age=31536000, immutable' },
    }
  }],
  ['GET', /^referrer\/([^/]+)$/, async (ctx) => {
    // Para el formulario de registro: ¿existe el local que te recomendó?
    const s = await col(ctx.db, 'shops').findOne({ slug: String(ctx.params[0]).toLowerCase().slice(0, 60) })
    if (!s) throw new HttpError(404, 'No encontramos ese local')
    return { name: s.name }
  }],
  ['GET', /^slug-available$/, async (ctx) => {
    const slug = ctx.query.get('slug') ?? ''
    const except = ctx.query.get('except')
    const s = await col(ctx.db, 'shops').findOne(except ? { slug, _id: { $ne: except } } : { slug })
    return { available: !s }
  }],

  // ----- catálogo -----
  ['GET', /^public\/catalog\/([^/]+)$/, async (ctx) => {
    const s = fromDoc<Shop>(await col(ctx.db, 'shops').findOne({ slug: ctx.params[0] }))
    return s ? catalogOf(ctx.db, withPlanLimits(publicShop(s))) : null
  }],
  ['GET', /^catalog\/([^/]+)$/, async (ctx) => catalogOf(ctx.db, await myShop(ctx, ctx.params[0]))],
  ['PUT', /^items\/(groups|options|presets|products|combos)\/([^/]+)$/, async (ctx) => {
    const shop = await myShop(ctx)
    const table = ctx.params[0] as CatalogTable
    const itemId = id(ctx.params[1])
    const existing = await col(ctx.db, table).findOne({ _id: itemId })
    if (existing && existing.shopId !== shop.id) throw new HttpError(403, 'Eso no es de tu local')
    const doc = cleanItem(table, obj(ctx.body), shop.id, itemId)
    await checkRefs(ctx.db, table, doc, shop.id)
    await col(ctx.db, table).replaceOne({ _id: itemId }, doc, { upsert: true })
    await notifyShop(shop.id, 'catalog')
    return { ok: true }
  }],
  ['DELETE', /^items\/(groups|options|presets|products|combos)\/([^/]+)$/, async (ctx) => {
    const shop = await myShop(ctx)
    const table = ctx.params[0] as CatalogTable
    const itemId = id(ctx.params[1])
    const mine = { _id: itemId, shopId: shop.id }
    if (!(await col(ctx.db, table).findOne(mine))) return { ok: true }
    const db = ctx.db
    // Borrados en cascada, igual que en el modo demo.
    if (table === 'groups') {
      const gone = (await col(db, 'options').find({ groupId: itemId, shopId: shop.id }).toArray()).map((o) => o._id as unknown as string)
      await col(db, 'options').deleteMany({ groupId: itemId, shopId: shop.id })
      if (gone.length) await col(db, 'presets').updateMany({ shopId: shop.id }, { $pull: { optionIds: { $in: gone } } } as Document)
    }
    if (table === 'options') await col(db, 'presets').updateMany({ shopId: shop.id }, { $pull: { optionIds: itemId } } as Document)
    if (table === 'presets') await col(db, 'combos').deleteMany({ shopId: shop.id, presetId: itemId })
    if (table === 'products') await col(db, 'combos').updateMany({ shopId: shop.id }, { $pull: { productIds: itemId } } as Document)
    await col(db, table).deleteOne(mine)
    await notifyShop(shop.id, 'catalog')
    return { ok: true }
  }],
  ['POST', /^positions$/, async (ctx) => {
    const shop = await myShop(ctx)
    const b = obj(ctx.body)
    const table = b.table as CatalogTable
    if (!TABLES.includes(table)) throw bad('Tabla inválida')
    if (!Array.isArray(b.rows) || b.rows.length > 200) throw bad('Filas inválidas')
    await Promise.all(
      b.rows.map((r) => {
        const row = obj(r)
        return col(ctx.db, table).updateOne({ _id: id(row.id), shopId: shop.id }, { $set: { position: int(row.position, 0, 10_000, 'posición') } })
      }),
    )
    await notifyShop(shop.id, 'catalog')
    return { ok: true }
  }],

  // ----- pedidos (cliente, sin login) -----
  ['POST', /^public\/orders$/, async (ctx) => {
    const b = obj(ctx.body)
    const shop = await shopBySlug(ctx.db, str(b.slug, 40, 'local'))
    if (!isShopOpen(shop)) throw bad('El local está cerrado')
    const name = str(b.customerName, 40, 'nombre')
    if (!name) throw bad('Poné tu nombre')
    const note = str(b.note, 200, 'aclaración', { optional: true })
    const order = await placeOrder(ctx.db, shop, name, note, cleanLines(b.lines))
    return { id: order.id }
  }],

  // ----- pedidos de grupo (cliente, sin login) -----
  ['POST', /^public\/groups$/, async (ctx) => {
    const b = obj(ctx.body)
    const shop = await shopBySlug(ctx.db, str(b.slug, 40, 'local'))
    if (!isShopOpen(shop)) throw bad('El local está cerrado')
    if (!isPro(shop)) throw new HttpError(403, 'Los pedidos de grupo no están disponibles en este local.')
    const hostName = str(b.hostName, 40, 'nombre')
    if (!hostName) throw bad('Poné tu nombre')
    // Antispam: no más de 20 grupos abiertos por local.
    const open = await col(ctx.db, GROUP_ORDERS).countDocuments({ shopId: shop.id, status: 'open', expiresAt: { $gt: new Date().toISOString() } })
    if (open >= 20) throw new HttpError(429, 'Hay muchos pedidos de grupo abiertos. Probá en un rato.')
    const now = new Date()
    const doc: GroupDoc = {
      _id: randomUUID(), shopId: shop.id, slug: shop.slug, hostName, status: 'open', orderId: null,
      createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + GROUP_HOURS * 3600_000).toISOString(),
      items: [], hostToken: randomUUID(), v: 0,
    }
    await col(ctx.db, GROUP_ORDERS).insertOne(doc as unknown as AnyDoc)
    return { id: doc._id, hostToken: doc.hostToken }
  }],
  ['GET', /^public\/groups\/([^/]+)$/, async (ctx) => {
    const g = (await col(ctx.db, GROUP_ORDERS).findOne({ _id: id(ctx.params[0]) })) as unknown as GroupDoc | null
    return g ? publicGroup(g) : null
  }],
  ['POST', /^public\/groups\/([^/]+)\/items$/, async (ctx) => {
    const groupId = id(ctx.params[0])
    const b = obj(ctx.body)
    const memberId = id(b.memberId)
    const who = str(b.who, 40, 'nombre')
    if (!who) throw bad('Poné tu nombre')
    const lines = cleanLines(b.lines, 20)
    const g = await groupDoc(ctx.db, groupId)
    openGroup(g)
    // Validamos contra el menú actual antes de sumarlo (que no explote al enviar).
    const shop = fromDoc<Shop>(await col(ctx.db, 'shops').findOne({ _id: g.shopId }))
    if (!shop) throw new HttpError(404, 'No existe el local')
    try {
      freezeLines(await catalogOf(ctx.db, publicShop(shop)), lines)
    } catch (e) {
      throw bad((e as Error).message)
    }
    const added = new Date().toISOString()
    await updateGroupItems(ctx.db, groupId, (doc) => {
      if (doc.items.length + lines.length > GROUP_MAX_ITEMS) throw bad('El grupo ya tiene demasiadas cosas')
      return [...doc.items, ...lines.map((line) => ({ id: randomUUID(), memberId, who, line: { ...line, who }, addedAt: added }))]
    })
    return { ok: true }
  }],
  ['DELETE', /^public\/groups\/([^/]+)\/items\/([^/]+)$/, async (ctx) => {
    const groupId = id(ctx.params[0])
    const itemId = id(ctx.params[1])
    const memberId = ctx.query.get('member') ?? ''
    const hostToken = ctx.query.get('host') ?? ''
    await updateGroupItems(ctx.db, groupId, (doc) => {
      const it = doc.items.find((x) => x.id === itemId)
      if (!it) return doc.items
      if (it.memberId !== memberId && doc.hostToken !== hostToken) throw new HttpError(403, 'Solo podés quitar lo tuyo')
      return doc.items.filter((x) => x.id !== itemId)
    })
    return { ok: true }
  }],
  ['POST', /^public\/groups\/([^/]+)\/send$/, async (ctx) => {
    const groupId = id(ctx.params[0])
    const b = obj(ctx.body)
    const g = await groupDoc(ctx.db, groupId)
    if (g.hostToken !== b.hostToken) throw new HttpError(403, 'Solo el organizador puede enviar el pedido')
    if (g.status === 'sent' && g.orderId) return { orderId: g.orderId }
    openGroup(g)
    if (!g.items.length) throw bad('Todavía nadie sumó nada')
    const note = str(b.note, 200, 'aclaración', { optional: true })
    // "Lo reservamos" para que un doble toque no cree dos pedidos.
    const lock = await col(ctx.db, GROUP_ORDERS).updateOne({ _id: groupId, status: 'open', v: g.v }, { $set: { status: 'sending' } })
    if (!lock.matchedCount) throw new HttpError(409, 'Alguien cambió el pedido justo ahora. Revisalo y volvé a enviarlo.')
    try {
      const shop = fromDoc<Shop>(await col(ctx.db, 'shops').findOne({ _id: g.shopId }))
      if (!shop) throw new HttpError(404, 'No existe el local')
      const order = await placeOrder(ctx.db, publicShop(shop), g.hostName, note, g.items.map((i) => ({ ...i.line, who: i.who })))
      await col(ctx.db, GROUP_ORDERS).updateOne({ _id: groupId }, { $set: { status: 'sent', orderId: order.id } })
      return { orderId: order.id }
    } catch (e) {
      await col(ctx.db, GROUP_ORDERS).updateOne({ _id: groupId, status: 'sending' }, { $set: { status: 'open' } })
      throw e
    }
  }],
  ['POST', /^public\/groups\/([^/]+)\/cancel$/, async (ctx) => {
    const groupId = id(ctx.params[0])
    const g = await groupDoc(ctx.db, groupId)
    if (g.hostToken !== obj(ctx.body).hostToken) throw new HttpError(403, 'Solo el organizador puede cancelarlo')
    if (g.status !== 'open') throw new HttpError(409, 'Este pedido de grupo ya no está abierto')
    await col(ctx.db, GROUP_ORDERS).updateOne({ _id: groupId, status: 'open' }, { $set: { status: 'cancelled' } })
    return { ok: true }
  }],
  ['GET', /^public\/orders\/([^/]+)$/, async (ctx) => {
    const found = fromDoc<Order & { pushSubs?: StoredSub[] }>(await col(ctx.db, 'orders').findOne({ _id: id(ctx.params[0]) }))
    if (!found) return null
    const { pushSubs, ...o } = found // las suscripciones no salen del servidor
    const s = withPlanLimits(fromDoc<Shop>(await col(ctx.db, 'shops').findOne({ _id: o.shopId }))!)
    return { ...o, pushCount: pushSubs?.length ?? 0, shop: { name: s.name, slug: s.slug, accent: s.accent, logoUrl: s.logoUrl ?? null, instagram: s.instagram ?? '', googleReviewUrl: s.googleReviewUrl ?? '', clientSound: s.clientSound !== false, clientVibrate: s.clientVibrate !== false, pro: isPro(s) }, kitchen: await kitchenOf(ctx.db, s) }
  }],
  ['POST', /^public\/orders\/([^/]+)\/cancel$/, async (ctx) => {
    const o = await orderById(ctx.db, id(ctx.params[0]))
    if (o.status !== 'pending') throw new HttpError(409, 'Ya está pagado: si querés cancelarlo, hablá con la caja.')
    await moveOrder(ctx.db, o, 'cancelled')
    return { ok: true }
  }],
  ['POST', /^public\/orders\/([^/]+)\/pickup$/, async (ctx) => {
    const o = await orderById(ctx.db, id(ctx.params[0]))
    if (o.status === 'delivered') return { ok: true }
    if (o.status !== 'ready') throw new HttpError(409, 'Todavía no está listo.')
    await moveOrder(ctx.db, o, 'delivered')
    return { ok: true }
  }],
  ['POST', /^public\/orders\/([^/]+)\/rate$/, async (ctx) => {
    const o = await orderById(ctx.db, id(ctx.params[0]))
    if (!['ready', 'delivered'].includes(o.status)) throw bad('Podés calificar cuando el pedido esté listo')
    if (o.rating) throw new HttpError(409, 'Este pedido ya fue calificado')
    const rated = fromDoc<Shop>(await col(ctx.db, 'shops').findOne({ _id: o.shopId }))
    if (!rated || !isPro(rated)) throw new HttpError(403, 'Las opiniones son del plan Pro')
    const b = obj(ctx.body)
    const rating = int(b.rating, 1, 5, 'calificación')
    const tags = Array.isArray(b.tags) ? b.tags.filter((t): t is string => typeof t === 'string').slice(0, 6).map((t) => t.slice(0, 40)) : []
    const comment = str(b.comment, 300, 'comentario', { optional: true })
    const r = await col(ctx.db, 'orders').updateOne(
      { _id: o.id, rating: null },
      { $set: { rating, ratingTags: tags, ratingComment: comment, ratedAt: new Date().toISOString() } },
    )
    if (r.matchedCount === 0) throw new HttpError(409, 'Este pedido ya fue calificado')
    await notifyShop(o.shopId)
    return { ok: true }
  }],
  // ----- notificaciones push (cliente) -----
  ['GET', /^public\/push\/key$/, async (ctx) => ({ publicKey: (await vapidKeys(ctx.db)).publicKey })],
  ['POST', /^public\/orders\/([^/]+)\/push$/, async (ctx) => {
    const o = await orderById(ctx.db, id(ctx.params[0]))
    if (['delivered', 'cancelled'].includes(o.status)) throw bad('Este pedido ya terminó')
    const shopOfOrder = fromDoc<Shop>(await col(ctx.db, 'shops').findOne({ _id: o.shopId }))
    if (!shopOfOrder || !isPro(shopOfOrder)) throw new HttpError(403, 'Las notificaciones no están disponibles en este local.')
    const sub = cleanSubscription(obj(ctx.body).subscription)
    if (!sub) throw bad('Suscripción inválida')
    const doc = await col(ctx.db, 'orders').findOne({ _id: o.id }, { projection: { pushSubs: 1 } })
    // Como mucho 3 dispositivos por pedido; si ya estaba, se reemplaza.
    const subs = ((doc?.pushSubs ?? []) as StoredSub[]).filter((x) => x.endpoint !== sub.endpoint).slice(-2)
    await col(ctx.db, 'orders').updateOne({ _id: o.id }, { $set: { pushSubs: [...subs, sub] } })
    // Si justo ya estaba listo, avisamos ahora.
    if (o.status === 'ready') await pushReady(ctx.db, o)
    return { ok: true }
  }],
  // Token de Ably para escuchar los avisos de un local (por link, pedido o id).
  ['GET', /^realtime\/token$/, async (ctx) => {
    const slug = ctx.query.get('slug'), orderId = ctx.query.get('order'), shopId = ctx.query.get('shop')
    let sid: string | null = null
    if (shopId) sid = (await myShop(ctx, id(shopId))).id
    else if (orderId) sid = (await orderById(ctx.db, id(orderId))).shopId
    else if (slug) sid = (await shopBySlug(ctx.db, str(slug, 40, 'local'))).id
    if (!sid) throw bad('Falta el local')
    // Identificador anónimo de la pantalla (lo genera el navegador). Si no viene o es raro, uno nuevo.
    const rawClient = ctx.query.get('client') ?? ''
    const clientId = /^[\w-]{8,64}$/.test(rawClient) ? `screen-${rawClient}` : `screen-${randomUUID()}`
    const tokenRequest = await subscribeToken(sid, clientId)
    return tokenRequest ? { enabled: true, channel: `shop:${sid}`, tokenRequest } : { enabled: false }
  }],
  ['GET', /^public\/board\/([^/]+)$/, async (ctx) => {
    const found = fromDoc<Shop>(await col(ctx.db, 'shops').findOne({ slug: ctx.params[0] }))
    if (!found) return null
    const s = withPlanLimits(found)
    const today = fromDocs<Order>(
      await col(ctx.db, 'orders').find({ shopId: s.id, createdAt: { $gte: startOfTodayAR() }, status: { $in: ['paid', 'ready'] } }).toArray(),
    )
    const pick = (o: Order) => ({ number: o.number, customerName: o.customerName })
    const board: Board = {
      shop: { name: s.name, accent: s.accent, logoUrl: s.logoUrl ?? null, tv: s.tv, isOpen: s.isOpen, schedule: s.schedule, muted: !!s.muted },
      promos: boardPromos(await catalogOf(ctx.db, publicShop(s))),
      preparing: today.filter((o) => o.status === 'paid').sort((a, b) => a.number - b.number).map(pick),
      ready: today.filter((o) => o.status === 'ready').sort((a, b) => (b.readyAt ?? '').localeCompare(a.readyAt ?? '')).map(pick),
    }
    return board
  }],

  // ----- pedidos (dueño: caja y cocina) -----
  ['GET', /^orders\/today\/([^/]+)$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    const docs = await col(ctx.db, 'orders').find({ shopId: shop.id, createdAt: { $gte: startOfTodayAR() } }, { sort: { number: 1 } }).toArray()
    return fromDocs<Order>(docs)
  }],
  // Pedidos de varios días (para la pestaña "Pedidos" de la caja). Fechas en hora de Argentina.
  ['GET', /^orders\/range\/([^/]+)$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    const day = /^\d{4}-\d{2}-\d{2}$/
    const from = ctx.query.get('from') ?? '', to = ctx.query.get('to') ?? from
    if (!day.test(from) || !day.test(to) || to < from) throw bad('Fechas inválidas')
    const start = new Date(`${from}T03:00:00.000Z`)
    const end = new Date(new Date(`${to}T03:00:00.000Z`).getTime() + 86400_000)
    if (end.getTime() - start.getTime() > 93 * 86400_000) throw bad('Elegí hasta 3 meses')
    const docs = await col(ctx.db, 'orders')
      .find({ shopId: shop.id, createdAt: { $gte: start.toISOString(), $lt: end.toISOString() } }, { sort: { createdAt: 1 }, limit: 5000, projection: { pushSubs: 0 } })
      .toArray()
    return fromDocs<Order>(docs)
  }],
  ['POST', /^orders\/([^/]+)\/status$/, async (ctx) => {
    const shop = await myShop(ctx)
    const o = await orderById(ctx.db, id(ctx.params[0]))
    if (o.shopId !== shop.id) throw new HttpError(403, 'Ese pedido no es de tu local')
    const status = obj(ctx.body).status as OrderStatus
    if (!(status in ALLOWED_FROM)) throw bad('Estado inválido')
    const now = new Date().toISOString()
    const extra: Record<string, unknown> = {}
    if (status === 'paid' && o.status === 'pending') extra.paidAt = now // "Deshacer" de la cocina no reinicia el reloj
    if (status === 'ready') extra.readyAt = now
    await moveOrder(ctx.db, o, status, extra)
    return { ok: true }
  }],
  ['GET', /^ratings\/([^/]+)$/, async (ctx) => {
    const shop = await myShop(ctx, ctx.params[0])
    if (!isPro(shop)) throw new HttpError(403, 'Las opiniones son del plan Pro')
    const docs = await col(ctx.db, 'orders')
      .find({ shopId: shop.id, rating: { $ne: null } }, { sort: { ratedAt: -1 }, limit: 200 })
      .toArray()
    return fromDocs<Order>(docs)
  }],
]

// ---------------------------------------------------------------------------

export async function handle(req: ApiRequest): Promise<ApiResponse> {
  const route = req.route.replace(/^\/+|\/+$/g, '')
  const matches = routes.filter(([, re]) => re.test(route))
  if (!matches.length) return json({ error: 'No existe esa ruta' }, 404)
  const hit = matches.find(([m]) => m === req.method)
  if (!hit) return json({ error: 'Método no permitido' }, 405)

  try {
    const db = await getDb()
    const params = (route.match(hit[1]) ?? []).slice(1).map(decodeURIComponent)
    const out = await hit[2]({ ...req, db, params })
    return isResponse(out) ? out : json(out ?? null)
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error('[api]', req.method, route, e)
    return json({ error: 'Algo salió mal en el servidor. Probá de nuevo.' }, 500)
  }
}
