import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { isValidSlug, slugify } from '../lib/format'
import { clearRef, getRef } from '../lib/referral'
import { Button, Field, Icon, PasswordInput, inputClass } from '../components/ui'

type SlugState = 'idle' | 'checking' | 'free' | 'taken' | 'invalid'

export default function Login() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'in' | 'up'>(params.get('crear') || params.get('ref') ? 'up' : 'in')
  useTitle(mode === 'in' ? 'Ingresar · Sanguchería QR' : 'Crear cuenta · Sanguchería QR')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [shopName, setShopName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [slugState, setSlugState] = useState<SlugState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const finalSlug = slugTouched ? slug : slugify(shopName)

  useEffect(() => {
    store.getSession().then((s) => s && nav('/admin', { replace: true })).catch(() => {})
  }, [nav])

  // ¿El link está libre? Consultamos un ratito después de que deja de escribir.
  useEffect(() => {
    if (mode !== 'up' || !finalSlug) return setSlugState('idle')
    if (!isValidSlug(finalSlug)) return setSlugState('invalid')
    setSlugState('checking')
    const t = setTimeout(() => {
      store.isSlugAvailable(finalSlug).then((ok) => setSlugState(ok ? 'free' : 'taken')).catch(() => setSlugState('idle'))
    }, 400)
    return () => clearTimeout(t)
  }, [finalSlug, mode])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode === 'up') {
      if (!isValidSlug(finalSlug)) return setError('El link tiene que tener entre 3 y 40 letras, números o guiones.')
      if (slugState === 'taken') return setError('Ese link ya está en uso, probá con otro.')
    }
    setLoading(true)
    try {
      if (mode === 'in') await store.signIn(email, password)
      else {
        await store.signUp(email, password, { name: shopName.trim(), slug: finalSlug, ref: getRef() })
        clearRef()
      }
      nav('/admin')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const slugHint = {
    idle: null,
    checking: <span className="text-muted">Revisando…</span>,
    free: <span className="inline-flex items-center gap-1 text-emerald-700"><Icon name="check" className="size-3.5" strokeWidth={2.6} /> Disponible</span>,
    taken: <span className="text-red-700">Ya está en uso, probá con otro</span>,
    invalid: <span className="text-red-700">Entre 3 y 40 letras, números o guiones</span>,
  }[slugState]

  return (
    <div className="grid min-h-dvh place-items-center px-6 py-10">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-4xl font-semibold tracking-tight">
          {mode === 'in' ? 'Pedidos por QR para tu sanguchería.' : 'Creá tu cuenta y tu local'}
        </h1>
        <p className="mt-2 text-muted">
          {mode === 'in'
            ? 'El cliente arma su sánguche desde el celular, paga en caja y la cocina lo recibe al toque.'
            : 'En un solo paso. Arranca con un menú de fiambres de ejemplo que después cambiás como quieras.'}
        </p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <Field label="Email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} autoComplete="email" />
          </Field>

          {mode === 'up' && (
            <>
              <Field label="Nombre del local">
                <input
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className={inputClass}
                  placeholder="Sanguchería Don Tito"
                  autoComplete="organization"
                />
              </Field>
              <Field
                label="Link del local"
                hint={
                  <span className="flex flex-wrap items-center justify-between gap-x-3">
                    <span className="truncate">{location.host}/p/{finalSlug || '…'}</span>
                    {slugHint}
                  </span>
                }
              >
                <div className="flex items-center rounded-xl border border-line bg-card focus-within:border-[var(--accent)]">
                  <span className="pl-3 text-sm text-muted">/p/</span>
                  <input
                    required
                    value={finalSlug}
                    onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)) }}
                    className="w-full min-w-0 bg-transparent py-2.5 pr-3 pl-0.5 text-[15px] outline-none"
                    placeholder="don-tito"
                    autoCapitalize="none"
                  />
                </div>
              </Field>
            </>
          )}

          <Field
            label="Contraseña"
            hint={mode === 'up' ? 'Mínimo 8 caracteres.' : <Link to={`/olvide${email ? `?email=${encodeURIComponent(email)}` : ''}`} className="underline underline-offset-4">¿Olvidaste tu contraseña?</Link>}
          >
            <PasswordInput
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            />
          </Field>

          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <Button type="submit" disabled={loading || (mode === 'up' && slugState === 'taken')} className="w-full">
            {loading ? 'Un segundo…' : mode === 'in' ? 'Entrar' : 'Crear cuenta y local'}
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-between gap-4 text-sm text-muted">
          <button
            type="button"
            onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(null) }}
            className="underline underline-offset-4"
          >
            {mode === 'in' ? '¿No tenés cuenta? Creala' : 'Ya tengo cuenta'}
          </button>
          <Link to="/" className="underline underline-offset-4">Qué es Sanguchería QR</Link>
        </div>
      </div>
    </div>
  )
}
