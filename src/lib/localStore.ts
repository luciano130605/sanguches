import { ALLOWED_FROM, statusConflict } from './types'
import type { Catalog, CatalogTable, Combo, Group, GroupOrder, KitchenInfo, Option, Order, Preset, Product, Shop, Store } from './types'
import { GROUP_HOURS, GROUP_MAX_ITEMS } from './types'
import { boardPromos, freezeLines, sandwichCount } from './pricing'
import { buildTemplate } from './template'
import { startOfTodayAR } from './format'
import { DEFAULT_SCHEDULE, isShopOpen } from './hours'

// Modo demo: todo vive en localStorage. Como las pantallas consultan
// cada pocos segundos, podés abrir cliente, caja y cocina en pestañas
// distintas del mismo navegador y ver el circuito completo.

const KEY = 'sanguche:db:v1'
const OWNER = 'demo'

type DB = {
  shops: (Shop & { ownerId: string })[]
  groups: Group[]
  options: Option[]
  presets: Preset[]
  products: Product[]
  combos: Combo[]
  orders: Order[]
  /** Pedidos de grupo (en el modo demo, con el token del organizador al lado). */
  groupOrders?: (Omit<GroupOrder, 'status'> & { status: 'open' | 'sent' | 'cancelled'; hostToken: string })[]
}

const uid = () => crypto.randomUUID()
const byPos = <T extends { position: number }>(a: T, b: T) => a.position - b.position

function seed(): DB {
  const shop = {
    id: uid(), ownerId: OWNER, slug: 'don-tito', name: 'Sanguchería Don Tito',
    tagline: 'Sánguches de fiambre, armados a tu gusto', accent: '#d9480f', basePrice: 3500,
    isOpen: true, closedMessage: 'Abrimos de lunes a sábado de 11 a 16 h.', minutesPerSandwich: 4,
    schedule: DEFAULT_SCHEDULE,
  }
  const t = buildTemplate(shop.id, uid)
  // En el ejemplo dejamos algo agotado, para que se vea cómo queda.
  t.options.forEach((o) => { if (o.name === 'Morrón asado') o.available = false })
  return { shops: [shop], ...t, orders: [] }
}

/** Datos guardados con una versión anterior: completamos lo que falta. */
function normalize(db: DB): DB {
  db.combos ??= []
  db.shops.forEach((s) => { s.minutesPerSandwich ??= 4; s.schedule ??= DEFAULT_SCHEDULE })
  return db
}

// ---------- Almacenamiento ----------
// Con `npm run dev` los datos viven en el servidor de desarrollo (archivo
// .demo-db.json), compartidos entre todos los dispositivos de la red.
// Si ese servidor no está (ej. un build estático), se usa el localStorage.

const API = '/__demo/db'
let sharedCheck: Promise<boolean> | null = null
const isShared = () =>
  (sharedCheck ??= fetch(API, { cache: 'no-store' })
    .then((r) => r.ok && r.headers.get('x-demo-db') === '1')
    .catch(() => false))

async function read(): Promise<{ version: number; db: DB }> {
  if (await isShared()) {
    const r = (await (await fetch(API, { cache: 'no-store' })).json()) as { version: number; data: DB | null }
    if (r.data) return { version: r.version, db: normalize(r.data) }
    // Vacío: cargamos el ejemplo.
    const db = seed()
    const put = await fetch(API, { method: 'PUT', body: JSON.stringify({ version: r.version, data: db }) })
    if (put.ok) return { version: ((await put.json()) as { version: number }).version, db }
    return read()
  }
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { version: 0, db: normalize(JSON.parse(raw) as DB) }
  } catch { /* datos corruptos */ }
  const db = seed()
  localStorage.setItem(KEY, JSON.stringify(db))
  return { version: 0, db }
}

const load = async () => (await read()).db

/** Lee, aplica el cambio y guarda. Si otro dispositivo escribió en el medio, reintenta. */
async function mutate<T>(fn: (db: DB) => T): Promise<T> {
  for (let i = 0; i < 6; i++) {
    const { version, db } = await read()
    const result = fn(db)
    if (!(await isShared())) {
      localStorage.setItem(KEY, JSON.stringify(db))
      return result
    }
    const put = await fetch(API, { method: 'PUT', body: JSON.stringify({ version, data: db }) })
    if (put.ok) return result
    if (put.status !== 409) throw new Error('No se pudo guardar')
  }
  throw new Error('Hay mucho movimiento, probá de nuevo')
}

export async function resetDemo() {
  if (await isShared()) await fetch(API, { method: 'DELETE' })
  localStorage.removeItem(KEY)
}

const strip = ({ ownerId: _o, ...s }: DB['shops'][number]): Shop => ({ ...s, pro: true })

function catalogOf(db: DB, s: DB['shops'][number]): Catalog {
  return {
    shop: strip(s),
    groups: db.groups.filter((x) => x.shopId === s.id).sort(byPos),
    options: db.options.filter((x) => x.shopId === s.id).sort(byPos),
    presets: db.presets.filter((x) => x.shopId === s.id).sort(byPos),
    products: db.products.filter((x) => x.shopId === s.id).sort(byPos),
    combos: db.combos.filter((x) => x.shopId === s.id).sort(byPos),
  }
}

/** Para el tiempo estimado: la cola de la cocina, sin datos de otros clientes. */
function kitchenOf(db: DB, s: DB['shops'][number]): KitchenInfo {
  const mine = db.orders.filter((o) => o.shopId === s.id && today(o))
  return {
    minutesPerSandwich: s.minutesPerSandwich,
    paid: mine.filter((o) => o.status === 'paid' && o.paidAt).map((o) => ({ id: o.id, paidAt: o.paidAt!, sandwiches: sandwichCount(o.lines) })),
    done: mine
      .filter((o) => (o.status === 'ready' || o.status === 'delivered') && o.paidAt && o.readyAt)
      .sort((a, b) => b.readyAt!.localeCompare(a.readyAt!))
      .slice(0, 10)
      .map((o) => ({ paidAt: o.paidAt!, readyAt: o.readyAt!, sandwiches: sandwichCount(o.lines) })),
  }
}

function upsert<T extends { id: string }>(list: T[], item: T) {
  const i = list.findIndex((x) => x.id === item.id)
  if (i >= 0) list[i] = item
  else list.push(item)
}


const today = (o: Order) => o.createdAt >= startOfTodayAR()

export const localStore: Store = {
  demo: true,

  async getSession() { return { userId: OWNER, email: 'demo@local' } },
  async signIn() {},
  async signUp() {},
  async signOut() {},
  async verifyEmail() { throw new Error('En el modo demo no hay emails') },
  async resendVerification() {},
  async forgotPassword() { throw new Error('En el modo demo no hay emails') },
  async resetPassword() { throw new Error('En el modo demo no hay emails') },
  async deleteAccount() { await resetDemo() },

  async getMyShop() {
    const s = (await load()).shops.find((s) => s.ownerId === OWNER)
    return s ? strip(s) : null
  },
  async createShop({ name, slug }) {
    const s = {
      id: uid(), ownerId: OWNER, slug, name, tagline: '', accent: '#d9480f', basePrice: 0,
      isOpen: false, closedMessage: '', minutesPerSandwich: 4, schedule: DEFAULT_SCHEDULE,
    }
    await mutate((db) => db.shops.push(s))
    return strip(s)
  },
  async updateShop(id, patch) {
    await mutate((db) => { db.shops = db.shops.map((s) => (s.id === id ? { ...s, ...patch } : s)) })
  },
  // En el modo demo el logo queda guardado como data URL dentro del local.
  async uploadLogo(shopId, dataUrl) {
    await mutate((db) => { db.shops = db.shops.map((s) => (s.id === shopId ? { ...s, logoUrl: dataUrl } : s)) })
    return dataUrl
  },
  async removeLogo(shopId) {
    await mutate((db) => { db.shops = db.shops.map((s) => (s.id === shopId ? { ...s, logoUrl: null } : s)) })
  },
  async referrerName() { return null },
  async isSlugAvailable(slug, exceptId) {
    return !(await load()).shops.some((s) => s.slug === slug && s.id !== exceptId)
  },

  async getCatalog(shopId) {
    const db = await load()
    const s = db.shops.find((s) => s.id === shopId)
    if (!s) throw new Error('No existe el local')
    return catalogOf(db, s)
  },
  async getCatalogBySlug(slug) {
    const db = await load()
    const s = db.shops.find((s) => s.slug === slug)
    return s ? catalogOf(db, s) : null
  },

  async saveGroup(g) { await mutate((db) => upsert(db.groups, g)) },
  async deleteGroup(id) {
    await mutate((db) => {
      const gone = new Set(db.options.filter((o) => o.groupId === id).map((o) => o.id))
      db.groups = db.groups.filter((g) => g.id !== id)
      db.options = db.options.filter((o) => o.groupId !== id)
      db.presets = db.presets.map((p) => ({ ...p, optionIds: p.optionIds.filter((x) => !gone.has(x)) }))
    })
  },
  async saveOption(o) { await mutate((db) => upsert(db.options, o)) },
  async deleteOption(id) {
    await mutate((db) => {
      db.options = db.options.filter((o) => o.id !== id)
      db.presets = db.presets.map((p) => ({ ...p, optionIds: p.optionIds.filter((x) => x !== id) }))
    })
  },
  async savePreset(p) { await mutate((db) => upsert(db.presets, p)) },
  async deletePreset(id) {
    await mutate((db) => {
      db.presets = db.presets.filter((p) => p.id !== id)
      db.combos = db.combos.filter((c) => c.presetId !== id) // un combo sin sánguche no tiene sentido
    })
  },
  async saveProduct(p) { await mutate((db) => upsert(db.products, p)) },
  async deleteProduct(id) {
    await mutate((db) => {
      db.products = db.products.filter((p) => p.id !== id)
      db.combos = db.combos.map((c) => ({ ...c, productIds: c.productIds.filter((x) => x !== id) }))
    })
  },
  async saveCombo(c) { await mutate((db) => upsert(db.combos, c)) },
  async deleteCombo(id) { await mutate((db) => { db.combos = db.combos.filter((c) => c.id !== id) }) },

  async savePositions(table: CatalogTable, rows) {
    const pos = new Map(rows.map((r) => [r.id, r.position]))
    await mutate((db) => {
      const list = db[table] as { id: string; position: number }[]
      for (const x of list) if (pos.has(x.id)) x.position = pos.get(x.id)!
    })
  },

  async createOrder(slug, { customerName, note, lines }) {
    return mutate((db) => {
      const s = db.shops.find((s) => s.slug === slug)
      if (!s) throw new Error('No existe el local')
      if (!isShopOpen(s)) throw new Error('El local está cerrado')
      const name = customerName.trim()
      if (!name || name.length > 40) throw new Error('Poné tu nombre')
      if (!lines.length) throw new Error('El pedido está vacío')

      const frozen = freezeLines(catalogOf(db, s), lines)
      const number = db.orders.filter((o) => o.shopId === s.id && today(o)).length + 1
      const order: Order = {
        id: uid(), shopId: s.id, number, customerName: name, note: note.trim().slice(0, 200),
        lines: frozen.lines, total: frozen.total, status: 'pending',
        createdAt: new Date().toISOString(), paidAt: null, readyAt: null,
        rating: null, ratingTags: [], ratingComment: '', ratedAt: null,
      }
      db.orders.push(order)
      return order.id
    })
  },

  async getOrder(id) {
    const db = await load()
    const o = db.orders.find((o) => o.id === id)
    if (!o) return null
    const s = db.shops.find((s) => s.id === o.shopId)!
    return { ...o, shop: { name: s.name, slug: s.slug, accent: s.accent, logoUrl: s.logoUrl ?? null, instagram: s.instagram ?? '', googleReviewUrl: s.googleReviewUrl ?? '', clientSound: s.clientSound !== false, clientVibrate: s.clientVibrate !== false, pro: true }, kitchen: kitchenOf(db, s) }
  },

  // En el modo demo no hay servidor de notificaciones: el aviso sale desde la página.
  async getPushKey() { return null },
  async savePushSubscription() {},

  async getBoard(slug) {
    const db = await load()
    const s = db.shops.find((s) => s.slug === slug)
    if (!s) return null
    const mine = db.orders.filter((o) => o.shopId === s.id && today(o))
    const pick = (o: Order) => ({ number: o.number, customerName: o.customerName })
    return {
      shop: { name: s.name, accent: s.accent, logoUrl: s.logoUrl ?? null, tv: s.tv, isOpen: s.isOpen, schedule: s.schedule, muted: !!s.muted },
      promos: boardPromos(catalogOf(db, s)),
      preparing: mine.filter((o) => o.status === 'paid').sort((a, b) => a.number - b.number).map(pick),
      ready: mine
        .filter((o) => o.status === 'ready')
        .sort((a, b) => (b.readyAt ?? '').localeCompare(a.readyAt ?? ''))
        .map(pick),
    }
  },

  async listOrdersRange(shopId, from, to) {
    const start = `${from}T03:00:00.000Z`
    const end = new Date(new Date(`${to}T03:00:00.000Z`).getTime() + 86400_000).toISOString()
    return (await load()).orders.filter((o) => o.shopId === shopId && o.createdAt >= start && o.createdAt < end).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  },

  async listTodayOrders(shopId) {
    return (await load()).orders.filter((o) => o.shopId === shopId && today(o)).sort((a, b) => a.number - b.number)
  },

  async setOrderStatus(id, status) {
    await mutate((db) => {
      const o = db.orders.find((o) => o.id === id)
      if (!o) throw new Error('No existe el pedido')
      // Un pedido vencido sigue "pending": se puede cobrar igual si el cliente está en la caja.
      if (!ALLOWED_FROM[status].includes(o.status)) throw new Error(statusConflict(o.status))
      const was = o.status
      o.status = status
      if (status === 'delivered') o.deliveredAt = new Date().toISOString()
      if (status === 'cancelled') o.cancelledAt = new Date().toISOString()
      const now = new Date().toISOString()
      if (status === 'paid' && was === 'pending') o.paidAt = now
      if (status === 'ready') o.readyAt = now
    })
  },

  async createGroup(slug, hostName) {
    return mutate((db) => {
      const s = db.shops.find((s) => s.slug === slug)
      if (!s) throw new Error('No existe el local')
      if (!isShopOpen(s)) throw new Error('El local está cerrado')
      const now = new Date()
      const g = {
        id: uid(), shopId: s.id, slug, hostName: hostName.trim().slice(0, 40), status: 'open' as const, orderId: null,
        createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + GROUP_HOURS * 3600_000).toISOString(), items: [], hostToken: uid(),
      }
      ;(db.groupOrders ??= []).push(g)
      return { id: g.id, hostToken: g.hostToken }
    })
  },
  async getGroup(id) {
    const g = (await load()).groupOrders?.find((g) => g.id === id)
    if (!g) return null
    const { hostToken: _t, ...rest } = g
    const expired = g.status === 'open' && g.expiresAt < new Date().toISOString()
    return { ...rest, status: expired ? 'expired' : g.status }
  },
  async addToGroup(id, { memberId, who, lines }) {
    await mutate((db) => {
      const g = db.groupOrders?.find((g) => g.id === id)
      if (!g || g.status !== 'open' || g.expiresAt < new Date().toISOString()) throw new Error('Este pedido de grupo ya no está abierto')
      const s = db.shops.find((s) => s.id === g.shopId)!
      freezeLines(catalogOf(db, s), lines) // valida
      if (g.items.length + lines.length > GROUP_MAX_ITEMS) throw new Error('El grupo ya tiene demasiadas cosas')
      const at = new Date().toISOString()
      g.items.push(...lines.map((line) => ({ id: uid(), memberId, who, line: { ...line, who }, addedAt: at })))
    })
  },
  async removeFromGroup(id, itemId, { memberId, hostToken }) {
    await mutate((db) => {
      const g = db.groupOrders?.find((g) => g.id === id)
      if (!g || g.status !== 'open') throw new Error('Este pedido de grupo ya no está abierto')
      const it = g.items.find((x) => x.id === itemId)
      if (it && it.memberId !== memberId && g.hostToken !== hostToken) throw new Error('Solo podés quitar lo tuyo')
      g.items = g.items.filter((x) => x.id !== itemId)
    })
  },
  async sendGroup(id, hostToken, note) {
    const g = (await load()).groupOrders?.find((g) => g.id === id)
    if (!g || g.hostToken !== hostToken) throw new Error('Solo el organizador puede enviar el pedido')
    if (g.status === 'sent' && g.orderId) return g.orderId
    if (g.status !== 'open') throw new Error('Este pedido de grupo ya no está abierto')
    if (!g.items.length) throw new Error('Todavía nadie sumó nada')
    const orderId = await localStore.createOrder(g.slug, { customerName: g.hostName, note, lines: g.items.map((i) => ({ ...i.line, who: i.who })) })
    await mutate((db) => {
      const x = db.groupOrders!.find((x) => x.id === id)!
      x.status = 'sent'
      x.orderId = orderId
    })
    return orderId
  },
  async cancelGroup(id, hostToken) {
    await mutate((db) => {
      const g = db.groupOrders?.find((g) => g.id === id)
      if (!g || g.hostToken !== hostToken) throw new Error('Solo el organizador puede cancelarlo')
      g.status = 'cancelled'
    })
  },

  // En el modo demo no hay planes: todo está habilitado.
  async getBilling() {
    return { plan: 'pro', pro: true, planUntil: null, cycle: null, ordersThisMonth: 0, limit: null, payments: [], mp: false, referrals: { joined: 0, rewarded: 0 } }
  },
  async confirmMpPayment() { throw new Error('Los planes no están en el modo demo') },
  async redeemCode() { throw new Error('Los planes no están en el modo demo') },
  async isAdmin() { return false },
  async listCodes() { return [] },
  async adminOverview(): Promise<never> { throw new Error('No disponible en el modo demo') },
  async createCodes() { throw new Error('Los planes no están en el modo demo') },
  async disableCode() { throw new Error('Los planes no están en el modo demo') },
  async startCheckout() { throw new Error('Los planes no están en el modo demo') },
  async getPayment() { throw new Error('Los planes no están en el modo demo') },
  async simulatePayment() { throw new Error('Los planes no están en el modo demo') },
  async cancelOrder(id) {
    await mutate((db) => {
      const o = db.orders.find((o) => o.id === id)
      if (!o) throw new Error('No existe el pedido')
      if (o.status !== 'pending') throw new Error('Ya está pagado: si querés cancelarlo, hablá con la caja.')
      o.status = 'cancelled'
    })
  },

  async confirmPickup(id) {
    await mutate((db) => {
      const o = db.orders.find((o) => o.id === id)
      if (!o) throw new Error('No existe el pedido')
      if (o.status === 'delivered') return
      if (o.status !== 'ready') throw new Error('Todavía no está listo.')
      o.status = 'delivered'
    })
  },

  async rateOrder(id, { rating, tags, comment }) {
    await mutate((db) => {
      const o = db.orders.find((o) => o.id === id)
      if (!o) throw new Error('No existe el pedido')
      if (!['ready', 'delivered'].includes(o.status)) throw new Error('Podés calificar cuando el pedido esté listo')
      if (o.rating) throw new Error('Este pedido ya fue calificado')
      if (!(rating >= 1 && rating <= 5)) throw new Error('Elegí de 1 a 5 estrellas')
      o.rating = Math.round(rating)
      o.ratingTags = tags.slice(0, 6)
      o.ratingComment = comment.trim().slice(0, 300)
      o.ratedAt = new Date().toISOString()
    })
  },

  async listRatings(shopId) {
    return (await load())
      .orders.filter((o) => o.shopId === shopId && o.rating)
      .sort((a, b) => (b.ratedAt ?? '').localeCompare(a.ratedAt ?? ''))
      .slice(0, 200)
  },
}
