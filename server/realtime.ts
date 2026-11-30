import Ably from 'ably'

/**
 * Tiempo real con Ably (WebSocket). Cuando cambia un pedido, el servidor
 * manda un aviso vacío al canal del local y las pantallas vuelven a pedir
 * los datos a la API (que mantiene los permisos de siempre). El aviso no
 * lleva datos de pedidos, por eso cualquiera puede escuchar el canal.
 *
 * Sin ABLY_API_KEY todo sigue andando: las pantallas consultan cada 3 s.
 */
let rest: Ably.Rest | null | undefined

function client() {
  if (rest === undefined) {
    const key = process.env.ABLY_API_KEY
    rest = key ? new Ably.Rest({ key }) : null
  }
  return rest
}

export const realtimeEnabled = () => client() !== null
export const shopChannel = (shopId: string) => `shop:${shopId}`

/** Avisa que algo cambió en el local. Nunca hace fallar el pedido. */
export async function notifyShop(shopId: string) {
  const c = client()
  if (!c) return
  try {
    await Promise.race([
      c.channels.get(shopChannel(shopId)).publish('changed', null),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ])
  } catch (e) {
    console.error('[realtime] no se pudo avisar', e)
  }
}

/** Token para escuchar (solo escuchar) el canal de un local, por 1 hora. */
export async function subscribeToken(shopId: string) {
  const c = client()
  if (!c) return null
  return c.auth.createTokenRequest({
    capability: JSON.stringify({ [shopChannel(shopId)]: ['subscribe'] }),
    ttl: 60 * 60 * 1000,
  })
}
