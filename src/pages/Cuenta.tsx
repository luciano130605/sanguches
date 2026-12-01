import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { Button, Field, PasswordInput, inputClass } from '../components/ui'

/** Pantallas de cuenta que se abren desde los emails: olvidé la contraseña, elegir una nueva y confirmar el email. */

function Shell({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-6 py-10">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-4xl font-semibold tracking-tight">{title}</h1>
        {text && <p className="mt-2 text-muted">{text}</p>}
        {children}
      </div>
    </div>
  )
}

const linkClass = 'underline underline-offset-4'

export function Olvide() {
  useTitle('Olvidé mi contraseña · Sanguchería QR')
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await store.forgotPassword(email.trim())
      setSent(true)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  if (sent)
    return (
      <Shell
        title="Revisá tu email"
        text={<>Si <b className="text-ink">{email.trim()}</b> tiene una cuenta, te mandamos un link para elegir una contraseña nueva. Vence en 1 hora. Si no lo ves, fijate en spam.</>}
      >
        <div className="mt-6 flex justify-between gap-4 text-sm text-muted">
          <button type="button" onClick={() => setSent(false)} className={linkClass}>Probar con otro email</button>
          <Link to="/login" className={linkClass}>Volver a ingresar</Link>
        </div>
      </Shell>
    )

  return (
    <Shell title="¿Olvidaste tu contraseña?" text="Poné el email de tu cuenta y te mandamos un link para elegir una nueva.">
      <form onSubmit={submit} className="mt-8 space-y-4">
        <Field label="Email">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} autoComplete="email" autoFocus />
        </Field>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <Button type="submit" disabled={loading} className="w-full">{loading ? 'Mandando…' : 'Mandarme el link'}</Button>
      </form>
      <p className="mt-4 text-sm text-muted"><Link to="/login" className={linkClass}>Volver a ingresar</Link></p>
    </Shell>
  )
}

export function Restablecer() {
  useTitle('Nueva contraseña · Sanguchería QR')
  const nav = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password !== repeat) return setError('Las dos contraseñas no coinciden.')
    setLoading(true)
    try {
      await store.resetPassword(token, password)
      nav('/admin', { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setLoading(false)
    }
  }

  if (!token)
    return (
      <Shell title="Falta el link" text="Abrí esta página desde el botón del email que te mandamos.">
        <p className="mt-6 text-sm text-muted"><Link to="/olvide" className={linkClass}>Pedir un link nuevo</Link></p>
      </Shell>
    )

  return (
    <Shell title="Elegí una contraseña nueva" text="Después de guardarla entrás directo a tu panel.">
      <form onSubmit={submit} className="mt-8 space-y-4">
        <Field label="Contraseña nueva" hint="Mínimo 8 caracteres.">
          <PasswordInput required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />
        </Field>
        <Field label="Repetila">
          <PasswordInput required minLength={8} value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" />
        </Field>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            {error} {error.includes('venció') && <Link to="/olvide" className={linkClass}>Pedir otro</Link>}
          </p>
        )}
        <Button type="submit" disabled={loading} className="w-full">{loading ? 'Guardando…' : 'Guardar y entrar'}</Button>
      </form>
    </Shell>
  )
}

export function Verificar() {
  useTitle('Confirmar email · Sanguchería QR')
  const nav = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'ok'; email: string } | { kind: 'error'; text: string }>({ kind: 'loading' })
  const once = useRef(false)

  useEffect(() => {
    if (once.current) return
    once.current = true
    if (!token) return setState({ kind: 'error', text: 'Abrí esta página desde el botón del email que te mandamos.' })
    store.verifyEmail(token).then((r) => setState({ kind: 'ok', email: r.email })).catch((e) => setState({ kind: 'error', text: (e as Error).message }))
  }, [token])

  if (state.kind === 'loading') return <Shell title="Confirmando…" />
  if (state.kind === 'error')
    return (
      <Shell title="No pudimos confirmar" text={state.text}>
        <p className="mt-6 text-sm text-muted"><Link to="/admin" className={linkClass}>Ir al panel</Link></p>
      </Shell>
    )
  return (
    <Shell title="¡Email confirmado!" text={<>Listo, <b className="text-ink">{state.email}</b> quedó confirmado. Te mandamos un email de bienvenida con los primeros pasos.</>}>
      <Button onClick={() => nav('/admin')} className="mt-8 w-full">Ir a mi panel</Button>
    </Shell>
  )
}
