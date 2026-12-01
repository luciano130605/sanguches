/** Invitaciones: el link es /?ref=<link-del-local>. Lo guardamos 30 días hasta que se cree la cuenta. */

const KEY = 'sq_ref'
const DAYS = 30

export function captureRef(search = location.search) {
  const ref = new URLSearchParams(search).get('ref')?.trim().toLowerCase()
  if (!ref || !/^[a-z0-9-]{3,40}$/.test(ref)) return
  try { localStorage.setItem(KEY, JSON.stringify({ ref, at: Date.now() })) } catch { /* sin storage */ }
}

export function getRef(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { ref: string; at: number } | null
    return v && Date.now() - v.at < DAYS * 86400_000 ? v.ref : null
  } catch {
    return null
  }
}

export function clearRef() {
  try { localStorage.removeItem(KEY) } catch { /* sin storage */ }
}

/** Acepta el link del local ("don-tito"), su menú (".../p/don-tito") o el link de invitación ("...?ref=don-tito"). */
export function parseRef(input: string): string {
  const t = input.trim().toLowerCase()
  if (!t) return ''
  const m = t.match(/[?&]ref=([a-z0-9-]+)/) ?? t.match(/\/p\/([a-z0-9-]+)/)
  if (m) return m[1]
  return t.replace(/^https?:\/\/[^/]+\/?/, '').replace(/^\/+|\/+$/g, '')
}

export const inviteLink = (slug: string) => `${location.origin}/?ref=${slug}`
