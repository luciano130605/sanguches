import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import type { Shop } from '../lib/types'
import { CYCLE_LABEL, FREE_ORDER_LIMIT, PLAN_ROWS, PRICES, type Billing, type BillingCycle } from '../lib/plans'
import { formatPrice } from '../lib/format'
import { Button, Icon } from './ui'

const fmtDate = (iso: string) => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

/** Pestaña "Plan": en qué plan está, cuántos pedidos lleva este mes y pasar a Pro. */
export default function PlanTab({ shop, onError }: { shop: Shop; onError: (e: unknown) => void }) {
  const nav = useNavigate()
  const [billing, setBilling] = useState<Billing | null>(null)
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const [busy, setBusy] = useState(false)

  useEffect(() => { store.getBilling(shop.id).then(setBilling).catch(onError) }, [shop.id, onError])

  async function upgrade() {
    setBusy(true)
    try {
      const id = await store.startCheckout(shop.id, cycle)
      nav(`/admin/pago/${id}`)
    } catch (e) {
      onError(e)
      setBusy(false)
    }
  }

  if (!billing) return <p className="text-muted">Cargando…</p>

  const used = billing.ordersThisMonth
  const pct = Math.min(100, Math.round((used / FREE_ORDER_LIMIT) * 100))
  const near = !billing.pro && pct >= 80

  return (
    <div className="space-y-8">
      {/* Plan actual */}
      <section className={`rounded-3xl p-6 ${billing.pro ? 'bg-ink text-paper' : 'bg-card ring-1 ring-line'}`}>
        <p className={`text-xs font-semibold uppercase tracking-widest ${billing.pro ? 'text-paper/60' : 'text-muted'}`}>Tu plan</p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-4xl font-extrabold">{billing.pro ? 'Pro' : 'Gratis'}</h2>
          {billing.pro && billing.planUntil && (
            <p className="text-sm text-paper/75">
              {billing.cycle ? `Plan ${CYCLE_LABEL[billing.cycle]} · ` : ''}vigente hasta el <strong className="text-paper">{fmtDate(billing.planUntil)}</strong>
            </p>
          )}
        </div>

        {billing.pro ? (
          <p className="mt-3 text-paper/80">Pedidos ilimitados, pedidos de grupo, notificaciones al celular y sin la leyenda de Sanguchería QR.</p>
        ) : (
          <div className="mt-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">Pedidos de este mes</span>
              <span className="tabular-nums text-muted"><strong className="text-ink">{used}</strong> de {FREE_ORDER_LIMIT}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={used} aria-valuemax={FREE_ORDER_LIMIT} aria-label="Pedidos usados este mes">
              <div className={`h-full rounded-full ${pct >= 100 ? 'bg-red-600' : near ? 'bg-amber-500' : 'bg-emerald-600'}`} style={{ width: `${pct}%` }} />
            </div>
            {pct >= 100 ? (
              <p className="mt-2 text-sm font-semibold text-red-700">Llegaste al límite: el QR no toma más pedidos hasta el mes que viene. Pasate a Pro para seguir.</p>
            ) : near ? (
              <p className="mt-2 text-sm font-semibold text-amber-700">Te quedan {FREE_ORDER_LIMIT - used} pedidos este mes.</p>
            ) : (
              <p className="mt-2 text-sm text-muted">El contador vuelve a cero el primer día de cada mes.</p>
            )}
          </div>
        )}
      </section>

      {/* Pasar a Pro / renovar */}
      <section className="rounded-3xl bg-card p-6 ring-1 ring-line">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-2xl font-bold">{billing.pro ? 'Extender Pro' : 'Pasate a Pro'}</h2>
          <div className="flex rounded-xl bg-paper p-1 ring-1 ring-line" role="group" aria-label="Forma de pago">
            {(['monthly', 'yearly'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cycle === c}
                onClick={() => setCycle(c)}
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-muted aria-pressed:bg-ink aria-pressed:text-paper"
              >
                {c === 'monthly' ? 'Mensual' : 'Anual · 2 meses gratis'}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-4 flex items-baseline gap-2">
          <span className="font-display text-5xl font-extrabold tabular-nums">{formatPrice(PRICES[cycle])}</span>
          <span className="text-muted">/ {cycle === 'monthly' ? 'mes' : 'año'}</span>
        </p>
        {cycle === 'yearly' && <p className="text-sm text-emerald-700">Equivale a {formatPrice(Math.round(PRICES.yearly / 12))} por mes.</p>}

        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-widest text-muted">
              <th className="pb-2 font-semibold" />
              <th className="w-24 pb-2 text-center font-semibold">Gratis</th>
              <th className="w-24 pb-2 text-center font-semibold text-[var(--accent)]">Pro</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {PLAN_ROWS.map((r) => (
              <tr key={r.label}>
                <td className="py-2.5 pr-3">{r.label}</td>
                {[r.free, r.pro].map((v, i) => (
                  <td key={i} className="py-2.5 text-center">
                    {typeof v === 'string' ? <span className="text-xs font-semibold">{v}</span>
                      : v ? <Icon name="check" className="mx-auto size-4 text-emerald-600" strokeWidth={2.6} />
                      : <span className="text-muted">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <Button onClick={upgrade} disabled={busy} className="mt-6 w-full py-3.5 text-base">
          {busy ? 'Un segundo…' : billing.pro ? `Extender ${CYCLE_LABEL[cycle]} · ${formatPrice(PRICES[cycle])}` : `Pasar a Pro · ${formatPrice(PRICES[cycle])}`}
        </Button>
        <p className="mt-2 text-center text-xs text-muted">Por ahora los pagos son de prueba: no se cobra nada.</p>
      </section>

      {billing.payments.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-bold">Pagos</h2>
          <ul className="mt-3 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
            {billing.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="block font-semibold">Pro {CYCLE_LABEL[p.cycle]}</span>
                  <span className="text-muted">{p.paidAt ? fmtDate(p.paidAt) : ''}</span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">{formatPrice(p.amount)}</span>
                  <span className={p.status === 'approved' ? 'text-emerald-700' : 'text-red-700'}>{p.status === 'approved' ? 'Aprobado' : 'Rechazado'}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
