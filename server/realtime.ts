import { createHttpClient, type PubSubHttpClient } from '@ably/pubsub-server'

/**
 * Tiempo real con Ably (WebSocket). Cuando cambia un pedido, el servidor
 * manda un aviso vacío al canal del local y las pantallas vuelven a pedir
 * los datos a la API (que mantiene los permisos de siempre). El aviso no
 * lleva datos de pedidos, por eso cualquiera puede escuchar el canal.
 *
 * Sin ABLY_API_KEY todo sigue andando: las pantallas consultan cada 3 s.
 */
let rest: PubSubHttpClient | null | undefined

/** Limpia lo que a veces se pega de más: espacios, comillas o "ABLY_API_KEY=". */
function readKey() {
  const raw = (process.env.ABLY_API_KEY ?? '').trim().replace(/^ABLY_API_KEY\s*=\s*/, '').replace(/^["']|["']$/g, '').trim()
  if (!raw) return null
  // Formato de Ably: appId.keyId:secreto
  if (!/^[\w-]+\.[\w-]+:[^\s*]+$/.test(raw)) {
    // Pistas para corregirla sin mostrar el secreto.
    const hints = {
      largo: raw.length,
      tienePunto: raw.includes('.'),
      tieneDosPuntos: raw.includes(':'),
      tieneAsteriscos: raw.includes('*'),
      tieneEspacios: /\s/.test(raw),
      caracteresDespuesDeDosPuntos: raw.includes(':') ? raw.split(':').slice(1).join(':').length : 0,
    }
    console.error('[realtime] ABLY_API_KEY no tiene el formato appId.keyId:secreto; se usa la consulta periódica', JSON.stringify(hints))
    return null
  }
  return raw
}

function client() {
  if (rest === undefined) {
    try {
      const key = readKey()
      rest = key ? createHttpClient({ key }) : null
    } catch (e) {
      console.error('[realtime] no se pudo iniciar Ably; se usa la consulta periódica', e)
      rest = null
    }
  }
  return rest
}

export const realtimeEnabled = () => client() !== null
export const shopChannel = (shopId: string) => `shop:${shopId}`

/**
 * Avisa que algo cambió en el local. Nunca hace fallar el pedido.
 * `kind`: 'changed' para pedidos, 'catalog' para menú, precios y datos del local.
 */
export async function notifyShop(shopId: string, kind: 'changed' | 'catalog' = 'changed') {
  try {
    const c = client()
    if (!c) return
    await Promise.race([
      c.channels.get(shopChannel(shopId)).publish(kind, null),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ])
  } catch (e) {
    console.error('[realtime] no se pudo avisar', e)
  }
}

/**
 * Token para escuchar (solo escuchar) el canal de un local, por 1 hora.
 * `clientId` identifica a la pantalla (Ably lo exige para cada dispositivo).
 */
export async function subscribeToken(shopId: string, clientId: string) {
  try {
    const c = client()
    if (!c) return null
    return await c.auth.createTokenRequest({
      clientId,
      capability: JSON.stringify({ [shopChannel(shopId)]: ['subscribe'] }),
      ttl: 60 * 60 * 1000,
    })
  } catch (e) {
    console.error('[realtime] no se pudo crear el token', e)
    return null
  }
}
