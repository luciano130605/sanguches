import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { HttpError } from './db.js'

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>

export const COOKIE = 'sq_session'
const MAX_AGE = 60 * 60 * 24 * 30 // 30 días

// ---------- Contraseñas (scrypt, con sal) ----------

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const hash = await scrypt(password, salt, 64)
  return `scrypt:${salt.toString('base64')}:${hash.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string) {
  const [kind, saltB64, hashB64] = stored.split(':')
  if (kind !== 'scrypt' || !saltB64 || !hashB64) return false
  const expected = Buffer.from(hashB64, 'base64')
  const got = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length)
  return timingSafeEqual(got, expected)
}

// ---------- Sesión: token firmado en una cookie httpOnly ----------

function secret() {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 16) throw new HttpError(500, 'Falta configurar SESSION_SECRET (mínimo 16 caracteres) en el servidor.')
  return s
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')
const sign = (data: string) => createHmac('sha256', secret()).update(data).digest('base64url')

export function createToken(userId: string) {
  const payload = b64url(JSON.stringify({ uid: userId, exp: Date.now() + MAX_AGE * 1000 }))
  return `${payload}.${sign(payload)}`
}

export function readToken(token: string | undefined): string | null {
  if (!token) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const good = sign(payload)
  if (good.length !== sig.length || !timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { uid: string; exp: number }
    return exp > Date.now() ? uid : null
  } catch {
    return null
  }
}

export function sessionCookie(token: string, secure: boolean) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure ? '; Secure' : ''}`
}

export const clearCookie = (secure: boolean) =>
  `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim())
  }
  return out
}
