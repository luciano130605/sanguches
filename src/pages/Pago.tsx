import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { CYCLE_LABEL, type Payment } from '../lib/plans'
import { formatPrice } from '../lib/format'
import { Button, Icon } from '../components/ui'

const fmtDate = (iso: string) => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

/**
 * Pantalla de pago DE PRUEBA para pasar a Pro. No pide datos de tarjeta ni cobra nada:
 * se elige si el pago sale aprobado o rechazado, para probar todo el circuito.
 */
export default function Pago() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [payment, setPayment] = useState<Payment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useTitle('Pago · Sanguchería QR')

  useEffect(() => {
    store.getSession().then((s) => {
      if (!s) return nav('/login', { replace: true })
      return store.getPayment(id).then(setPayment)
    }).catch((e) => setError((e as Error).message))
  }, [id, nav])

  async function simulate(result: 'approved' | 'rejected') {
    setBusy(true)
    setError(null)
    try {
      setPayment(await store.simulatePayment(id, result))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (error && !payment)
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-display text-2xl font-bold">{error}</p>
          <Link to="/admin" className="mt-3 inline-block font-semibold underline underline-offset-4">Volver al panel</Link>
        </div>
      </div>
    )
  if (!payment) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>

  return (
    <div className="min-h-dvh bg-paper">
      <div className="bg-amber-100 px-4 py-2.5 text-center text-sm font-semibold text-amber-900">
        Pago de prueba: no se cobra nada y no se piden datos de tarjeta.
      </div>
      <div className="mx-auto max-w-md px-5 py-10">
        <Link to="/admin" className="-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
          <Icon name="back" /> Volver al panel
        </Link>

        {payment.status === 'pending' && (
          <>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight">Pasar a Pro</h1>
            <div className="mt-6 rounded-3xl bg-card p-6 ring-1 ring-line">
              <p className="text-sm text-muted">Sanguchería QR</p>
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <p className="text-lg font-semibold">Plan Pro {CYCLE_LABEL[payment.cycle]}</p>
                <p className="font-display text-3xl font-extrabold tabular-nums">{formatPrice(payment.amount)}</p>
              </div>
              <hr className="my-5 border-line" />
              <p className="text-sm text-muted">Elegí cómo querés que salga el pago de prueba:</p>
              <div className="mt-4 grid gap-2">
                <button
                  onClick={() => simulate('approved')}
                  disabled={busy}
                  className="w-full rounded-xl bg-emerald-600 py-3.5 text-base font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy ? 'Procesando…' : 'Simular pago aprobado'}
                </button>
                <Button variant="secondary" onClick={() => simulate('rejected')} disabled={busy} className="w-full py-3.5 text-base">
                  Simular pago rechazado
                </Button>
              </div>
              {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
            </div>
          </>
        )}

        {payment.status === 'approved' && (
          <div className="mt-10 text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-600 text-white"><Icon name="check" className="size-8" strokeWidth={2.6} /></span>
            <h1 className="mt-5 font-display text-3xl font-extrabold">¡Ya sos Pro!</h1>
            {payment.until && <p className="mt-2 text-muted">Tu plan está vigente hasta el <strong className="text-ink">{fmtDate(payment.until)}</strong>.</p>}
            <Button onClick={() => nav('/admin')} className="mt-8 px-6 py-3 text-base">Ir al panel</Button>
          </div>
        )}

        {payment.status === 'rejected' && (
          <div className="mt-10 text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-red-600 text-white"><Icon name="x" className="size-8" strokeWidth={2.6} /></span>
            <h1 className="mt-5 font-display text-3xl font-extrabold">El pago fue rechazado</h1>
            <p className="mt-2 text-muted">No se hizo ningún cambio en tu plan.</p>
            <Button onClick={() => nav('/admin?tab=plan')} className="mt-8 px-6 py-3 text-base">Probar de nuevo</Button>
          </div>
        )}
      </div>
    </div>
  )
}
