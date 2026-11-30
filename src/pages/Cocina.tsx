import { Link } from 'react-router-dom'
import type { OrderLine } from '../lib/types'
import { minutesSince } from '../lib/pricing'
import { useNow, useTitle } from '../lib/hooks'
import { useStaff } from '../lib/useStaff'
import { Icon, LiveBadge } from '../components/ui'

/** Pantalla oscura para la cocina: solo pedidos ya cobrados, el más viejo primero. */
export default function Cocina() {
  const { shop, orders, error, setStatus, live } = useStaff()
  const now = useNow(20_000)
  useTitle(shop ? `Cocina · ${shop.name}` : 'Cocina')

  if (!shop) return <div className="grid min-h-dvh place-items-center bg-kitchen text-white/60">Cargando…</div>

  const cooking = orders
    .filter((o) => o.status === 'paid')
    .sort((a, b) => (a.paidAt ?? '').localeCompare(b.paidAt ?? ''))
  const recent = orders
    .filter((o) => o.status === 'ready')
    .sort((a, b) => (b.readyAt ?? '').localeCompare(a.readyAt ?? ''))
    .slice(0, 6)

  return (
    <div style={{ ['--accent' as string]: shop.accent }} className="min-h-dvh bg-kitchen text-white">
      <header className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
        <p className="flex items-center gap-2 font-display text-2xl font-bold">
          <Icon name="chef" className="size-7" /> Cocina <span className="text-white/40 tabular-nums">· {cooking.length} en preparación</span>
        </p>
        <div className="flex items-center gap-4">
          <LiveBadge live={live} dark />
          <Link to="/admin" className="text-sm font-semibold text-white/50 underline underline-offset-4">Panel</Link>
        </div>
      </header>
      {error && <p className="bg-red-900/60 px-5 py-2 text-center text-sm">{error}</p>}

      <main className="p-5">
        {cooking.length === 0 ? (
          <p className="grid min-h-[50dvh] place-items-center text-center text-xl text-white/40">
            Sin pedidos pendientes. Cuando la caja cobre uno, aparece acá.
          </p>
        ) : (
          <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
            {cooking.map((o) => {
              const mins = minutesSince(o.paidAt, now)
              const late = mins >= 10
              return (
                <li key={o.id} className="flex flex-col overflow-hidden rounded-2xl bg-card text-ink">
                  <div className={`flex items-baseline justify-between gap-3 px-4 py-3 ${late ? 'bg-red-600 text-white' : 'bg-ink text-paper'}`}>
                    <span className="font-display text-4xl leading-none font-extrabold tabular-nums">#{o.number}</span>
                    <span className="min-w-0 flex-1 truncate text-lg font-semibold">{o.customerName}</span>
                    <span className="flex items-center gap-1 text-sm font-semibold tabular-nums opacity-80"><Icon name="clock" className="size-3.5" />{mins} min</span>
                  </div>
                  <ul className="flex-1 divide-y divide-line px-4">
                    {o.lines.map((l, i) => <KitchenLine key={i} line={l} />)}
                  </ul>
                  {o.note && (
                    <p className="mx-4 mb-3 flex items-start gap-2 rounded-lg bg-amber-200 px-3 py-2 font-semibold text-amber-950"><Icon name="alert" className="mt-0.5 size-5 shrink-0" />{o.note}</p>
                  )}
                  <button
                    onClick={() => setStatus(o.id, 'ready')}
                    className="m-3 mt-0 flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-4 text-lg font-bold text-white active:scale-[.99]"
                  >
                    <Icon name="done" className="size-6" /> Listo
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {recent.length > 0 && (
          <section className="mt-10">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-white/40">Recién terminados</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {recent.map((o) => (
                <li key={o.id} className="flex items-center gap-2 rounded-xl bg-white/5 py-1.5 pr-1.5 pl-3">
                  <span className="font-bold tabular-nums">#{o.number}</span>
                  <span className="text-white/60">{o.customerName}</span>
                  <button onClick={() => setStatus(o.id, 'paid')} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-white/50 hover:bg-white/10 hover:text-white">
                    <Icon name="undo" className="size-3.5" /> Deshacer
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  )
}

function KitchenLine({ line }: { line: OrderLine }) {
  if (line.type === 'product')
    return (
      <li className="py-3 text-lg font-semibold">
        <span className="tabular-nums">{line.qty} ×</span> {line.name}
      </li>
    )
  // Agrupamos por paso: "Pan: Francés", "Salsas: Mayonesa, Alioli".
  const byGroup = new Map<string, string[]>()
  for (const o of line.options) byGroup.set(o.group, [...(byGroup.get(o.group) ?? []), o.name])
  return (
    <li className="py-3">
      {line.type === 'combo' && (
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--accent)]">{line.name}</p>
      )}
      <p className="text-lg font-bold">{line.preset ?? 'Sánguche armado'}</p>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[15px]">
        {[...byGroup].map(([g, names]) => (
          <div key={g} className="contents">
            <dt className="text-muted">{g}</dt>
            <dd className="font-medium">{names.join(', ')}</dd>
          </div>
        ))}
      </dl>
      {line.type === 'combo' && line.products.length > 0 && (
        <p className="mt-2 text-[15px] font-semibold">+ {line.products.join(' + ')}</p>
      )}
    </li>
  )
}
