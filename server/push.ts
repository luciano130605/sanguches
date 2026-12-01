import webpush, { type PushSubscription } from 'web-push'
import type { Db } from 'mongodb'

/**
 * Notificaciones push (Web Push) para avisarle al cliente que su pedido está listo,
 * aunque tenga la pantalla apagada o el navegador cerrado.
 *
 * Las claves VAPID se generan solas la primera vez y quedan guardadas en la base
 * (colección `settings`), así no hay que cargar nada en Vercel.
 */

type Keys = { publicKey: string; privateKey: string }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDoc = { _id: string; [k: string]: any }

let cached: Keys | null = null

export async function vapidKeys(db: Db): Promise<Keys> {
  if (cached) return cached
  const settings = db.collection<AnyDoc>('settings')
  let doc = await settings.findOne({ _id: 'vapid' })
  if (!doc) {
    const k = webpush.generateVAPIDKeys()
    try {
      await settings.insertOne({ _id: 'vapid', publicKey: k.publicKey, privateKey: k.privateKey, createdAt: new Date().toISOString() })
    } catch {
      // Otra instancia las creó al mismo tiempo: usamos esas.
    }
    doc = await settings.findOne({ _id: 'vapid' })
  }
  cached = { publicKey: doc!.publicKey, privateKey: doc!.privateKey }
  return cached
}

export type StoredSub = { endpoint: string; keys: { p256dh: string; auth: string } }

/** Valida lo que manda el navegador (solo https y campos esperados). */
export function cleanSubscription(raw: unknown): StoredSub | null {
  const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null
  const endpoint = s?.endpoint, p256dh = s?.keys?.p256dh, auth = s?.keys?.auth
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || endpoint.length > 1000) return null
  if (typeof p256dh !== 'string' || p256dh.length > 200 || typeof auth !== 'string' || auth.length > 100) return null
  return { endpoint, keys: { p256dh, auth } }
}

export type PushPayload = { title: string; body: string; url: string; tag: string; icon?: string; vibrate?: boolean; silent?: boolean }

/**
 * Manda la notificación a todas las suscripciones del pedido.
 * Devuelve las que ya no sirven (el navegador las dio de baja) para borrarlas.
 * Nunca hace fallar al que la llama.
 */
export async function sendPush(db: Db, subs: StoredSub[], payload: PushPayload): Promise<string[]> {
  if (!subs.length) return []
  const gone: string[] = []
  try {
    const keys = await vapidKeys(db)
    const options = {
      vapidDetails: { subject: 'mailto:avisos@sangucheria.qr.lucianodelapena.com', publicKey: keys.publicKey, privateKey: keys.privateKey },
      TTL: 60 * 30, // si el celular está sin señal, la entregamos hasta 30 min después
      urgency: 'high' as const,
      timeout: 4000,
    }
    await Promise.allSettled(
      subs.map((s) =>
        webpush.sendNotification(s as PushSubscription, JSON.stringify(payload), options).catch((e: { statusCode?: number }) => {
          if (e?.statusCode === 404 || e?.statusCode === 410) gone.push(s.endpoint)
          else console.error('[push] no se pudo enviar', e?.statusCode ?? e)
        }),
      ),
    )
  } catch (e) {
    console.error('[push] error', e)
  }
  return gone
}
