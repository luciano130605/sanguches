import type { Schedule } from './hours.js'
import type { TvSettings } from './tv.js'
import type { AdminOverview, Billing, BillingCycle, GiftCode, Payment, PlanId } from './plans.js'
import type { Promo } from './pricing.js'
// ---------- Catálogo (lo configura el dueño) ----------

export type Shop = {
  id: string
  slug: string
  name: string
  tagline: string
  accent: string
  /** Precio del sánguche sin nada; cada ingrediente suma su propio precio. */
  basePrice: number
  isOpen: boolean
  closedMessage: string
  /** Minutos que tarda un sánguche; se usa hasta que haya tiempos reales del día. */
  minutesPerSandwich: number
  /** Horario semanal. Con `auto`, abre y cierra solo (y `isOpen` no se usa). */
  schedule?: Schedule
  /** Logo del local (URL). Se cambia con uploadLogo/removeLogo, no con updateShop. */
  logoUrl?: string | null
  /** Usuario de Instagram, sin @. */
  instagram?: string
  /** Link para dejar reseña en Google. */
  googleReviewUrl?: string
  /** Opciones de la tele del llamador. */
  tv?: TvSettings
  /** Silencia las pantallas del local (llamador, caja, cocina). */
  muted?: boolean
  /** Aviso de "¡Listo!" en el celular del cliente: sonido y vibración (por defecto, sí). */
  clientSound?: boolean
  clientVibrate?: boolean
  /** Plan (lo cambia solo el servidor al aprobarse un pago). */
  plan?: PlanId
  planUntil?: string | null
  planCycle?: BillingCycle | null
  /** Calculado por el servidor: tiene Pro vigente. */
  pro?: boolean
}

/** Un paso del armado: Pan, Fiambre, Salsas… */
export type Group = {
  id: string
  shopId: string
  name: string
  /** 0 = opcional */
  minSelect: number
  /** 0 = sin límite */
  maxSelect: number
  position: number
}

export type Option = {
  id: string
  shopId: string
  groupId: string
  name: string
  price: number
  available: boolean
  position: number
}

/** Sánguche "de la casa": un armado predefinido que el cliente puede tocar. */
export type Preset = {
  id: string
  shopId: string
  name: string
  description: string
  optionIds: string[]
  available: boolean
  position: number
}

/** Bebidas, papas, postres: se piden por cantidad. */
export type Product = {
  id: string
  shopId: string
  name: string
  price: number
  available: boolean
  position: number
}

/** Combo fijo: un "de la casa" + acompañamientos, a precio cerrado. */
export type Combo = {
  id: string
  shopId: string
  name: string
  description: string
  presetId: string
  productIds: string[]
  price: number
  available: boolean
  position: number
}

export type Catalog = {
  shop: Shop
  groups: Group[]
  options: Option[]
  presets: Preset[]
  products: Product[]
  combos: Combo[]
}

// ---------- Pedidos ----------

/** En un pedido de grupo: para quién es cada cosa. */
type ForWho = { who?: string }

/** Lo que manda el cliente: solo ids. El precio lo calcula el servidor. */
export type CartLine =
  | ({ type: 'sandwich'; key: string; presetId: string | null; optionIds: string[] } & ForWho)
  | ({ type: 'product'; key: string; productId: string; qty: number } & ForWho)
  | ({ type: 'combo'; key: string; comboId: string } & ForWho)

/** Lo que queda guardado: nombres y precios congelados al momento del pedido. */
export type FrozenOption = { group: string; name: string; price: number }

export type OrderLine =
  | ({
      type: 'sandwich'
      preset: string | null
      options: FrozenOption[]
      qty: number
      price: number
    } & ForWho)
  | ({ type: 'product'; name: string; qty: number; price: number } & ForWho)
  | ({
      type: 'combo'
      name: string
      preset: string
      options: FrozenOption[]
      products: string[]
      qty: number
      price: number
    } & ForWho)

export type OrderStatus = 'pending' | 'paid' | 'ready' | 'delivered' | 'cancelled'

/**
 * Desde qué estados se puede pasar a cada uno. Evita carreras: por ejemplo,
 * que la caja cobre un pedido que el cliente acaba de cancelar.
 */
export const ALLOWED_FROM: Record<OrderStatus, OrderStatus[]> = {
  pending: [],
  paid: ['pending', 'ready'], // 'ready' → 'paid' es el "Deshacer" de la cocina
  ready: ['paid'],
  delivered: ['ready'],
  cancelled: ['pending'],
}

/** Mensaje cuando el cambio de estado ya no corresponde. */
export function statusConflict(current: OrderStatus) {
  if (current === 'cancelled') return 'El cliente canceló este pedido.'
  if (current === 'paid') return 'Este pedido ya está cobrado.'
  return 'Este pedido cambió de estado. La pantalla se actualiza sola.'
}

export type Order = {
  id: string
  shopId: string
  number: number
  customerName: string
  note: string
  lines: OrderLine[]
  total: number
  status: OrderStatus
  createdAt: string
  paidAt: string | null
  readyAt: string | null
  /** Calificación del cliente, 1 a 5. */
  rating: number | null
  ratingTags: string[]
  ratingComment: string
  ratedAt: string | null
  deliveredAt?: string | null
  cancelledAt?: string | null
}

export type RatingInput = { rating: number; tags: string[]; comment: string }

export const RATING_TAGS = {
  good: ['Riquísimo', 'Rápido', 'Bien armado', 'Buena atención', 'Buen precio'],
  bad: ['Tardó mucho', 'Faltó algo', 'Llegó frío', 'Mal armado', 'Caro'],
} as const

/** Lo mínimo de la cocina para estimar el tiempo (sin nombres de otros clientes). */
export type KitchenInfo = {
  minutesPerSandwich: number
  /** Pedidos cobrados que todavía se están preparando. */
  paid: { id: string; paidAt: string; sandwiches: number }[]
  /** Últimos pedidos terminados hoy, para medir el tiempo real. */
  done: { paidAt: string; readyAt: string; sandwiches: number }[]
}

export type PublicOrder = Order & {
  shop: Pick<Shop, 'name' | 'slug' | 'accent' | 'logoUrl' | 'instagram' | 'googleReviewUrl' | 'clientSound' | 'clientVibrate' | 'pro'>
  kitchen?: KitchenInfo
  /** Cuántos dispositivos pidieron la notificación de "listo". */
  pushCount?: number
}

/** Lo que guarda el navegador al aceptar notificaciones (Web Push). */
export type PushSubscriptionJSON = { endpoint: string; keys: { p256dh: string; auth: string } }

export type Board = {
  shop: Pick<Shop, 'name' | 'accent' | 'logoUrl' | 'tv' | 'isOpen' | 'schedule' | 'muted'>
  preparing: { number: number; customerName: string }[]
  ready: { number: number; customerName: string }[]
  /** Combos (o sánguches de la casa) para mostrar cuando no hay pedidos. */
  promos?: Promo[]
}

// ---------- Pedidos de grupo ----------

/** Lo que sumó cada persona al grupo. */
export type GroupItem = { id: string; memberId: string; who: string; line: CartLine; addedAt: string }

/** Un pedido de grupo: cada uno suma lo suyo y el organizador lo envía como un solo pedido. */
export type GroupOrder = {
  id: string
  shopId: string
  slug: string
  hostName: string
  status: 'open' | 'sent' | 'cancelled' | 'expired'
  orderId: string | null
  createdAt: string
  expiresAt: string
  items: GroupItem[]
}

/** Un grupo abierto dura 2 horas. */
export const GROUP_HOURS = 2
export const GROUP_MAX_ITEMS = 60

export type Session = { userId: string; email: string | null; emailVerified?: boolean }

type Row = { id: string; position: number }
export type CatalogTable = 'groups' | 'options' | 'presets' | 'products' | 'combos'

export interface Store {
  demo: boolean

  getSession(): Promise<Session | null>
  signIn(email: string, password: string): Promise<void>
  /** Con `shop`, crea la cuenta y el local en un solo paso. */
  signUp(email: string, password: string, shop?: { name: string; slug: string; ref?: string | null }): Promise<void>
  /** Borra la cuenta, su local, el menú y todos los pedidos. Pide la contraseña. */
  deleteAccount(password: string): Promise<void>
  signOut(): Promise<void>
  /** Confirmar el email con el token del link. Devuelve el email confirmado. */
  verifyEmail(token: string): Promise<{ email: string }>
  resendVerification(): Promise<void>
  /** Manda el email para cambiar la contraseña (si la cuenta existe). */
  forgotPassword(email: string): Promise<void>
  /** Cambia la contraseña con el token del email y deja la sesión iniciada. */
  resetPassword(token: string, password: string): Promise<void>

  getMyShop(): Promise<Shop | null>
  createShop(data: Pick<Shop, 'name' | 'slug'>): Promise<Shop>
  updateShop(id: string, patch: Partial<Omit<Shop, 'id'>>): Promise<void>
  isSlugAvailable(slug: string, exceptId?: string): Promise<boolean>
  /** Nombre del local con ese link (para "¿Te recomendó otro local?"), o null si no existe. */
  referrerName(slug: string): Promise<string | null>
  /** Sube el logo (data URL ya achicada en el navegador). Devuelve la URL nueva. */
  uploadLogo(shopId: string, dataUrl: string): Promise<string>
  removeLogo(shopId: string): Promise<void>

  getCatalog(shopId: string): Promise<Catalog>
  getCatalogBySlug(slug: string): Promise<Catalog | null>
  saveGroup(g: Group): Promise<void>
  deleteGroup(id: string): Promise<void>
  saveOption(o: Option): Promise<void>
  deleteOption(id: string): Promise<void>
  savePreset(p: Preset): Promise<void>
  deletePreset(id: string): Promise<void>
  saveProduct(p: Product): Promise<void>
  deleteProduct(id: string): Promise<void>
  saveCombo(c: Combo): Promise<void>
  deleteCombo(id: string): Promise<void>
  savePositions(table: CatalogTable, rows: Row[]): Promise<void>

  /** Cliente anónimo. Devuelve el id del pedido. */
  createOrder(slug: string, input: { customerName: string; note: string; lines: CartLine[] }): Promise<string>
  /** Cliente anónimo, con el id (no adivinable) del pedido. */
  getOrder(id: string): Promise<PublicOrder | null>
  /** Pantalla pública del llamador. */
  getBoard(slug: string): Promise<Board | null>
  /** Dueño: pedidos de hoy. */
  listTodayOrders(shopId: string): Promise<Order[]>
  /** Pedidos entre dos días (YYYY-MM-DD, hora de Argentina), ambos incluidos. */
  listOrdersRange(shopId: string, from: string, to: string): Promise<Order[]>
  setOrderStatus(id: string, status: OrderStatus): Promise<void>
  /** Pedido de grupo: lo crea el organizador. `hostToken` le permite enviarlo o cancelarlo. */
  createGroup(slug: string, hostName: string): Promise<{ id: string; hostToken: string }>
  getGroup(id: string): Promise<GroupOrder | null>
  addToGroup(id: string, input: { memberId: string; who: string; lines: CartLine[] }): Promise<void>
  /** Cada uno quita lo suyo; el organizador puede quitar cualquier cosa. */
  removeFromGroup(id: string, itemId: string, auth: { memberId: string; hostToken?: string }): Promise<void>
  /** El organizador lo envía: se crea un solo pedido. Devuelve su id. */
  sendGroup(id: string, hostToken: string, note: string): Promise<string>
  cancelGroup(id: string, hostToken: string): Promise<void>

  /** Plan del local: estado, pedidos del mes y pagos. */
  getBilling(shopId: string): Promise<Billing>
  /** Empieza un pago para pasar a Pro. Con Mercado Pago, trae el link al checkout. */
  startCheckout(shopId: string, cycle: BillingCycle): Promise<{ id: string; checkoutUrl: string | null }>
  getPayment(paymentId: string): Promise<Payment>
  /** Pago de prueba: aprobar o rechazar (no se cobra nada). */
  simulatePayment(paymentId: string, result: 'approved' | 'rejected'): Promise<Payment>
  /** Al volver de Mercado Pago: el servidor consulta el pago y lo aplica. */
  confirmMpPayment(paymentId: string, mpPaymentId: string): Promise<Payment>
  /** Canjea un código de regalo. */
  redeemCode(shopId: string, code: string): Promise<{ until: string; forever: boolean; months: number | null }>
  /** Administrador del producto (códigos de regalo). */
  isAdmin(): Promise<boolean>
  listCodes(): Promise<GiftCode[]>
  adminOverview(): Promise<AdminOverview>
  createCodes(input: { months: number | null; count: number; note: string }): Promise<string[]>
  disableCode(code: string): Promise<void>

  /** Cliente: cancela su pedido mientras todavía no lo pagó. */
  cancelOrder(id: string): Promise<void>
  /** Clave pública para las notificaciones push (null en el modo demo). */
  getPushKey(): Promise<string | null>
  /** Cliente: pide que le avisen al celular cuando el pedido esté listo. */
  savePushSubscription(orderId: string, sub: PushSubscriptionJSON): Promise<void>
  /** Cliente: "Ya lo recibí". Pasa de listo a entregado y sale del llamador. */
  confirmPickup(id: string): Promise<void>

  /** Cliente: califica su pedido una sola vez, cuando ya está listo o entregado. */
  rateOrder(id: string, input: RatingInput): Promise<void>
  /** Dueño: últimas calificaciones. */
  listRatings(shopId: string): Promise<Order[]>
}

/** Un pedido sin pagar vence a los 15 minutos y nunca llega a cocina. */
export const EXPIRE_MINUTES = 15
