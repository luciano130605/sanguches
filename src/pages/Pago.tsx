import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { CYCLE_LABEL, type Payment } from '../lib/plans'
import { formatPrice } from '../lib/format'
import { Button, Icon } from '../components/ui'

const fmtDate = (iso: string) => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

/**
 * Pantalla del pago para pasar a Pro.
 * - Con Mercado Pago: es donde se vuelve del checkout; el servidor confirma el pago con Mercado Pago.
 * - Sin Mercado Pago: pago DE PRUEBA, sin datos de tarjeta; se elige si sale aprobado o rechazado.
 */
export default function Pago() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [params] = useSearchParams()
  // Mercado Pago vuelve con ?payment_id=…&status=… (o collection_id en versiones viejas).
  const mpPaymentId = params.get('payment_id') ?? params.get('collection_id')
  const mpStatus = params.get('status') ?? params.get('collection_status')
  const [payment, setPayment] = useState<Payment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useTitle('Pago · Sanguchería QR')

  useEffect(() => {
    store.getSession().then(async (s) => {
      if (!s) return nav('/login', { replace: true })
      const p = await store.getPayment(id)
      setPayment(p)
      // Volvió de Mercado Pago: confirmamos (si queda "en proceso", reintentamos un rato).
      if (p.kind === 'mp' && p.status === 'pending' && mpPaymentId && mpPaymentId !== 'null') {
        for (let i = 0; i < 15; i++) {
          const r = await store.confirmMpPayment(id, mpPaymentId)
          setPayment(r)
          if (r.status !== 'pending') break
          await new Promise((res) => setTimeout(res, 4000))
        }
      }
    }).catch((e) => setError((e as Error).message))
  }, [id, nav, mpPaymentId])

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
        {payment.kind === 'mp'
          ? 'Mercado Pago en modo prueba: pagá con una tarjeta de prueba, no se cobra nada.'
          : 'Pago de prueba: no se cobra nada y no se piden datos de tarjeta.'}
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
              {payment.kind === 'mp' ? (
                mpPaymentId ? (
                  <p className="text-center text-muted" role="status">
                    {mpStatus === 'pending' || mpStatus === 'in_process'
                      ? 'Mercado Pago está procesando el pago. Esperá unos segundos…'
                      : 'Confirmando el pago con Mercado Pago…'}
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-muted">Vas a pagar en la página de Mercado Pago y después volvés acá.</p>
                    <button
                      onClick={() => payment.checkoutUrl && (location.href = payment.checkoutUrl)}
                      disabled={!payment.checkoutUrl}
                      className="mt-4 w-full rounded-xl bg-ink py-3.5 text-base font-semibold text-paper disabled:opacity-50"
                    >
                      Pagar con Mercado Pago
                    </button>
                  </>
                )
              ) : (
                <>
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
                </>
              )}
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
