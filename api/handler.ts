import type { IncomingMessage, ServerResponse } from 'node:http'
import { handle } from '../server/api.js'
import { parseCookies } from '../server/auth.js'

/**
 * Función de Vercel. vercel.json manda todo /api/* acá (como ?route=...),
 * así es una sola función para toda la API.
 */
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const route = url.searchParams.get('route') ?? url.pathname.replace(/^\/api\/?/, '')
  url.searchParams.delete('route')

  const out = await handle({
    method: req.method ?? 'GET',
    route,
    query: url.searchParams,
    body: req.body ?? null, // Vercel ya parsea el JSON
    cookies: parseCookies(req.headers.cookie),
    secure: (req.headers['x-forwarded-proto'] ?? 'https') === 'https',
    origin: `${req.headers['x-forwarded-proto'] ?? 'https'}://${req.headers['x-forwarded-host'] ?? req.headers.host}`,
  })

  res.statusCode = out.status
  if (out.raw) {
    res.setHeader('content-type', out.raw.contentType)
    res.setHeader('cache-control', out.raw.cacheControl ?? 'no-store')
    res.end(out.raw.data)
    return
  }
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  if (out.cookies?.length) res.setHeader('set-cookie', out.cookies)
  res.end(JSON.stringify(out.body ?? null))
}
