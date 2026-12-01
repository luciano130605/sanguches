import type { Board, Catalog, GroupOrder, Order, PublicOrder, Session, Shop, Store } from './types'
import type { AdminOverview, Billing, GiftCode, Payment } from './plans'

/**
 * Implementación real: habla con la API (/api/*), que guarda en MongoDB.
 * La sesión del dueño viaja en una cookie httpOnly que pone el servidor.
 */

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    throw new Error('No hay conexión. Revisá internet y probá de nuevo.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? 'Algo salió mal. Probá de nuevo.')
  return data as T
}

const enc = encodeURIComponent

export const apiStore: Store = {
  demo: false,

  getSession: () => api<Session | null>('GET', 'auth/session'),
  async signIn(email, password) { await api('POST', 'auth/login', { email, password }) },
  async signUp(email, password, shop) {
    await api('POST', 'auth/signup', shop ? { email, password, shopName: shop.name, slug: shop.slug, ref: shop.ref ?? undefined } : { email, password })
  },
  async deleteAccount(password) { await api('POST', 'auth/delete-account', { password }) },
  async signOut() { await api('POST', 'auth/logout') },
  verifyEmail: (token) => api<{ email: string }>('POST', 'auth/verify', { token }),
  async resendVerification() { await api('POST', 'auth/resend-verification') },
  async forgotPassword(email) { await api('POST', 'auth/forgot', { email }) },
  async resetPassword(token, password) { await api('POST', 'auth/reset', { token, password }) },

  getMyShop: () => api<Shop | null>('GET', 'my/shop'),
  createShop: (data) => api<Shop>('POST', 'shops', data),
  async updateShop(id, patch) { await api('PATCH', `shops/${enc(id)}`, patch) },
  async referrerName(slug) {
    try { return (await api<{ name: string }>('GET', `referrer/${enc(slug)}`)).name } catch { return null }
  },
  async isSlugAvailable(slug, exceptId) {
    const q = new URLSearchParams({ slug, ...(exceptId ? { except: exceptId } : {}) })
    return (await api<{ available: boolean }>('GET', `slug-available?${q}`)).available
  },

  async uploadLogo(shopId, dataUrl) {
    return (await api<{ logoUrl: string }>('POST', `shops/${enc(shopId)}/logo`, { dataUrl })).logoUrl
  },
  async removeLogo(shopId) { await api('DELETE', `shops/${enc(shopId)}/logo`) },

  getCatalog: (shopId) => api<Catalog>('GET', `catalog/${enc(shopId)}`),
  getCatalogBySlug: (slug) => api<Catalog | null>('GET', `public/catalog/${enc(slug)}`),

  async saveGroup(g) { await api('PUT', `items/groups/${enc(g.id)}`, g) },
  async deleteGroup(id) { await api('DELETE', `items/groups/${enc(id)}`) },
  async saveOption(o) { await api('PUT', `items/options/${enc(o.id)}`, o) },
  async deleteOption(id) { await api('DELETE', `items/options/${enc(id)}`) },
  async savePreset(p) { await api('PUT', `items/presets/${enc(p.id)}`, p) },
  async deletePreset(id) { await api('DELETE', `items/presets/${enc(id)}`) },
  async saveProduct(p) { await api('PUT', `items/products/${enc(p.id)}`, p) },
  async deleteProduct(id) { await api('DELETE', `items/products/${enc(id)}`) },
  async saveCombo(c) { await api('PUT', `items/combos/${enc(c.id)}`, c) },
  async deleteCombo(id) { await api('DELETE', `items/combos/${enc(id)}`) },
  async savePositions(table, rows) { await api('POST', 'positions', { table, rows }) },

  async createOrder(slug, input) {
    return (await api<{ id: string }>('POST', 'public/orders', { slug, ...input })).id
  },
  getOrder: (id) => api<PublicOrder | null>('GET', `public/orders/${enc(id)}`),
  getBoard: (slug) => api<Board | null>('GET', `public/board/${enc(slug)}`),
  listTodayOrders: (shopId) => api<Order[]>('GET', `orders/today/${enc(shopId)}`),
  listOrdersRange: (shopId, from, to) => api<Order[]>('GET', `orders/range/${enc(shopId)}?from=${from}&to=${to}`),
  async setOrderStatus(id, status) { await api('POST', `orders/${enc(id)}/status`, { status }) },
  createGroup: (slug, hostName) => api<{ id: string; hostToken: string }>('POST', 'public/groups', { slug, hostName }),
  getGroup: (id) => api<GroupOrder | null>('GET', `public/groups/${enc(id)}`),
  async addToGroup(id, input) { await api('POST', `public/groups/${enc(id)}/items`, input) },
  async removeFromGroup(id, itemId, { memberId, hostToken }) {
    const q = new URLSearchParams({ member: memberId, ...(hostToken ? { host: hostToken } : {}) })
    await api('DELETE', `public/groups/${enc(id)}/items/${enc(itemId)}?${q}`)
  },
  async sendGroup(id, hostToken, note) {
    return (await api<{ orderId: string }>('POST', `public/groups/${enc(id)}/send`, { hostToken, note })).orderId
  },
  async cancelGroup(id, hostToken) { await api('POST', `public/groups/${enc(id)}/cancel`, { hostToken }) },
  getBilling: (shopId) => api<Billing>('GET', `billing/${enc(shopId)}`),
  startCheckout: (shopId, cycle) => api<{ id: string; checkoutUrl: string | null }>('POST', `billing/${enc(shopId)}/checkout`, { cycle }),
  confirmMpPayment: (id, mpPaymentId) => api<Payment>('POST', `billing/payments/${enc(id)}/mp-confirm`, { mpPaymentId }),
  redeemCode: (shopId, code) => api<{ until: string; forever: boolean; months: number | null }>('POST', `billing/${enc(shopId)}/redeem`, { code }),
  async isAdmin() { return (await api<{ admin: boolean }>('GET', 'admin/me')).admin },
  listCodes: () => api<GiftCode[]>('GET', 'admin/codes'),
  adminOverview: () => api<AdminOverview>('GET', 'admin/overview'),
  async createCodes(input) { return (await api<{ codes: string[] }>('POST', 'admin/codes', input)).codes },
  async disableCode(code) { await api('POST', `admin/codes/${enc(code)}/disable`) },
  getPayment: (id) => api<Payment>('GET', `billing/payments/${enc(id)}`),
  simulatePayment: (id, result) => api<Payment>('POST', `billing/payments/${enc(id)}/simulate`, { result }),
  async cancelOrder(id) { await api('POST', `public/orders/${enc(id)}/cancel`) },
  async getPushKey() { return (await api<{ publicKey: string }>('GET', 'public/push/key')).publicKey },
  async savePushSubscription(id, subscription) { await api('POST', `public/orders/${enc(id)}/push`, { subscription }) },
  async confirmPickup(id) { await api('POST', `public/orders/${enc(id)}/pickup`) },
  async rateOrder(id, input) { await api('POST', `public/orders/${enc(id)}/rate`, input) },
  listRatings: (shopId) => api<Order[]>('GET', `ratings/${enc(shopId)}`),
}
