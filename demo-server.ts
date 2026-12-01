import fs from 'node:fs'
import path from 'node:path'
import type { Connect, Plugin } from 'vite'

/**
 * Modo demo compartido: mientras corre `npm run dev`, los datos se guardan
 * en `.demo-db.json` en lugar del navegador. Así el celular (cliente) y la
 * compu (caja, cocina) ven los mismos pedidos sin configurar Supabase.
 *
 * Cada escritura manda la versión que leyó; si otro dispositivo escribió
 * en el medio, responde 409 y el cliente reintenta con los datos frescos.
 */
export function demoServer(): Plugin {
  const file = path.resolve('.demo-db.json')
  let state: { version: number; data: unknown } = { version: 0, data: null }
  try {
    state = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch { /* primera vez */ }

  const persist = () => fs.writeFile(file, JSON.stringify(state), () => {})

  // Direcciones de red del servidor (ej. http://192.168.0.15:5173/), para armar el QR.
  let network: () => string[] = () => []

  const handler: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url?.startsWith('/__demo/net')) {
      res.setHeader('content-type', 'application/json')
      return res.end(JSON.stringify({ urls: network() }))
    }
    if (!req.url?.startsWith('/__demo/db')) return next()
    res.setHeader('content-type', 'application/json')
    res.setHeader('x-demo-db', '1')
    res.setHeader('cache-control', 'no-store')

    if (req.method === 'GET') return res.end(JSON.stringify(state))

    if (req.method === 'DELETE') {
      state = { version: state.version + 1, data: null }
      persist()
      return res.end(JSON.stringify({ version: state.version }))
    }

    if (req.method === 'PUT') {
      let body = ''
      req.on('data', (c) => (body += c))
      req.on('end', () => {
        try {
          const { version, data } = JSON.parse(body)
          if (version !== state.version) {
            res.statusCode = 409
            return res.end(JSON.stringify({ version: state.version }))
          }
          state = { version: state.version + 1, data }
          persist()
          res.end(JSON.stringify({ version: state.version }))
        } catch {
          res.statusCode = 400
          res.end('{}')
        }
      })
      return
    }
    next()
  }

  return {
    name: 'sanguche-demo-db',
    configureServer: (server) => {
      network = () => server.resolvedUrls?.network ?? []
      server.middlewares.use(handler)
    },
    configurePreviewServer: (server) => {
      network = () => server.resolvedUrls?.network ?? []
      server.middlewares.use(handler)
    },
  }
}

/**
 * La API (server/api.ts) dentro de `npm run dev`, igual que en Vercel.
 * Se activa cuando hay MONGODB_URI en el .env (o MONGODB_URI=memory para
 * probar sin Atlas).
 */
export function apiDevServer(): Plugin {
  return {
    name: 'sanguche-api-dev',
    configureServer(server) {
      if (!process.env.MONGODB_URI) return
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const body = await new Promise<unknown>((resolve) => {
            let raw = ''
            req.on('data', (c) => (raw += c))
            req.on('end', () => {
              try { resolve(raw ? JSON.parse(raw) : null) } catch { resolve(null) }
            })
          })
          const url = new URL(req.url, 'http://localhost')
          const { handle } = (await server.ssrLoadModule('/server/api.ts')) as typeof import('./server/api.ts')
          const { parseCookies } = (await server.ssrLoadModule('/server/auth.ts')) as typeof import('./server/auth.ts')
          const out = await handle({
            method: req.method ?? 'GET',
            route: url.pathname.replace(/^\/api\/?/, ''),
            query: url.searchParams,
            body,
            cookies: parseCookies(req.headers.cookie),
            secure: req.headers['x-forwarded-proto'] === 'https',
            origin: `${req.headers['x-forwarded-proto'] ?? 'http'}://${req.headers['x-forwarded-host'] ?? req.headers.host}`,
          })
          res.statusCode = out.status
          if (out.raw) {
            res.setHeader('content-type', out.raw.contentType)
            res.setHeader('cache-control', out.raw.cacheControl ?? 'no-store')
            res.end(out.raw.data)
            return
          }
          res.setHeader('content-type', 'application/json; charset=utf-8')
          if (out.cookies?.length) res.setHeader('set-cookie', out.cookies)
          res.end(JSON.stringify(out.body ?? null))
        } catch (e) {
          next(e)
        }
      })
    },
  }
}
