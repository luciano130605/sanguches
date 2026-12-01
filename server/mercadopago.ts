/**
 * Mercado Pago (Checkout Pro). Con un Access Token DE PRUEBA (empieza con TEST-) todo es de prueba:
 * se paga con tarjetas de prueba y no se cobra nada. El servidor nunca confía en lo que dice el
 * navegador: el estado del pago se consulta siempre a la API de Mercado Pago con nuestra clave.
 */
const API = 'https://api.mercadopago.com'

export const mpToken = () => (process.env.MP_ACCESS_TOKEN ?? '').trim() || null
export const mpEnabled = () => !!mpToken()
export const mpIsTest = () => mpToken()?.startsWith('TEST-') ?? false

async function mp<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const token = mpToken()
  if (!token) throw new Error('Mercado Pago no está configurado')
  const r = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  })
  const data = (await r.json().catch(() => ({}))) as T & { message?: string }
  if (!r.ok) throw new Error(`Mercado Pago respondió ${r.status}: ${data.message ?? 'error'}`)
  return data
}

/** Crea la "preferencia" de pago y devuelve el link al checkout de Mercado Pago. */
export async function createPreference(input: {
  paymentId: string
  title: string
  amount: number
  returnUrl: string
  notificationUrl: string
  email?: string | null
}) {
  const pref = await mp<{ id: string; init_point: string; sandbox_init_point?: string }>('POST', '/checkout/preferences', {
    items: [{ id: 'plan-pro', title: input.title, quantity: 1, unit_price: input.amount, currency_id: 'ARS' }],
    external_reference: input.paymentId,
    back_urls: { success: input.returnUrl, failure: input.returnUrl, pending: input.returnUrl },
    auto_return: 'approved',
    notification_url: input.notificationUrl,
    ...(input.email ? { payer: { email: input.email } } : {}),
    statement_descriptor: 'SANGUCHERIA QR',
  })
  // Con credenciales de prueba se usa el checkout de prueba.
  return { preferenceId: pref.id, url: (mpIsTest() && pref.sandbox_init_point) || pref.init_point }
}

export type MpPayment = { id: number; status: string; external_reference: string | null; transaction_amount: number; currency_id: string }

export const getMpPayment = (id: string) => mp<MpPayment>('GET', `/v1/payments/${encodeURIComponent(id)}`)
