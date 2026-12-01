import { useEffect, useRef, useState } from 'react'

/** A qué local escuchar: por su link, por un pedido, o por id (solo el dueño). */
export type LiveTarget = { slug: string } | { order: string } | { shop: string }

type TokenAnswer = { enabled: false } | { enabled: true; channel: string; tokenRequest: unknown }

const enabled = import.meta.env.VITE_BACKEND === 'mongo'

/** Id anónimo y fijo de este navegador (Ably cuenta cada pantalla una vez por mes). */
function screenId() {
  const KEY = 'sanguche:screen-id'
  try {
    let v = localStorage.getItem(KEY)
    if (!v) { v = crypto.randomUUID(); localStorage.setItem(KEY, v) }
    return v
  } catch {
    return crypto.randomUUID()
  }
}

async function fetchToken(target: LiveTarget): Promise<TokenAnswer> {
  const q = new URLSearchParams({ ...(target as Record<string, string>), client: screenId() })
  const r = await fetch(`/api/realtime/token?${q}`, { credentials: 'same-origin' })
  if (!r.ok) throw new Error(`token ${r.status}`)
  return r.json()
}

/**
 * Escucha por WebSocket (Ably) los avisos de un local y llama a `onChange`
 * cada vez que algo cambia. Devuelve `true` mientras está conectado, para
 * que la pantalla consulte menos seguido. Si Ably no está configurado o se
 * corta, devuelve `false` y la pantalla sigue consultando cada pocos segundos.
 */
export function useLive(target: LiveTarget | null, onChange: () => void, events?: ('changed' | 'catalog')[]): boolean {
  const [connected, setConnected] = useState(false)
  const cb = useRef(onChange)
  cb.current = onChange
  const key = target ? JSON.stringify(target) : ''
  const eventsKey = events?.join(',') ?? ''

  useEffect(() => {
    if (!enabled || !key) return
    const t = JSON.parse(key) as LiveTarget
    let closed = false
    let client: import('@ably/pubsub-device').PubSubClient | null = null
    let debounce: ReturnType<typeof setTimeout> | undefined
    // Si llegan varios avisos juntos, una sola recarga.
    const fire = () => { clearTimeout(debounce); debounce = setTimeout(() => cb.current(), 120) }

    ;(async () => {
      const first = await fetchToken(t)
      if (!first.enabled || closed) return
      const { createClient } = await import('@ably/pubsub-device')
      if (closed) return
      let pending: TokenAnswer | null = first
      client = createClient({
        authCallback: (_params, done) => {
          // El primer token ya lo tenemos; los siguientes (renovación) se piden de nuevo.
          const p = pending ? Promise.resolve(pending) : fetchToken(t)
          pending = null
          p.then((a) => (a.enabled ? done(null, a.tokenRequest as never) : done('Tiempo real desactivado', null)))
            .catch((e) => done(String(e), null))
        },
        closeOnUnload: true,
      })
      client.connection.on((change) => {
        if (closed) return
        const up = change.current === 'connected'
        setConnected(up)
        // Al (re)conectar puede habernos faltado algún aviso: recargamos una vez.
        if (up) fire()
      })
      // Solo los avisos que le importan a esta pantalla (ej. el menú solo escucha 'catalog').
      const channel = client.channels.get(first.channel)
      if (eventsKey) await channel.subscribe(eventsKey.split(','), () => fire())
      else await channel.subscribe(() => fire())
    })().catch((e) => console.warn('[tiempo real] sin conexión, se usa consulta periódica', e))

    return () => {
      closed = true
      clearTimeout(debounce)
      setConnected(false)
      client?.close()
    }
  }, [key, eventsKey])

  return connected
}

/** Intervalo de consulta: lento si hay tiempo real (solo de respaldo), rápido si no. */
export const pollMs = (live: boolean) => (live ? 30_000 : 3_000)
