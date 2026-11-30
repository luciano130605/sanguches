import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { Button, Field, inputClass } from '../components/ui'

export default function Login() {
  const nav = useNavigate()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  useTitle(mode === 'in' ? 'Ingresar · Sanguchería QR' : 'Crear cuenta · Sanguchería QR')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    store.getSession().then((s) => s && nav('/admin', { replace: true }))
  }, [nav])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'in') await store.signIn(email, password)
      else await store.signUp(email, password)
      nav('/admin')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-4xl font-semibold tracking-tight">Pedidos por QR para tu sanguchería.</h1>
        <p className="mt-2 text-muted">El cliente arma su sánguche desde el celular, paga en caja y la cocina lo recibe al toque.</p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <Field label="Email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} autoComplete="email" />
          </Field>
          <Field label="Contraseña">
            <input
              type="password" required minLength={8} value={password}
              onChange={(e) => setPassword(e.target.value)} className={inputClass}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            />
          </Field>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? 'Un segundo…' : mode === 'in' ? 'Entrar' : 'Crear cuenta'}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(null) }}
          className="mt-4 text-sm text-muted underline underline-offset-4"
        >
          {mode === 'in' ? '¿No tenés cuenta? Creala' : 'Ya tengo cuenta'}
        </button>
      </div>
    </div>
  )
}
