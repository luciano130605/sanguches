import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { FOREVER, type AdminOverview, type AdminShopRow } from '../lib/plans'
import { Icon } from '../components/ui'

const money = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
const date = (iso: string) => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 60) return `hace ${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`
}

const isActive = (r: AdminShopRow) => !!r.lastOrderAt && Date.now() - new Date(r.lastOrderAt).getTime() < 7 * 86400_000

function planLabel(r: AdminShopRow) {
  if (r.planUntil === FOREVER) return 'Pro para siempre'
  if (r.pro && r.planUntil) return `Pro hasta ${date(r.planUntil)}`
  return 'Gratis'
}

const PAY_KIND: Record<string, string> = { mp: 'Mercado Pago', simulated: 'Prueba', code: 'Código', referral: 'Referido' }

/** Panel del administrador del producto (luciano.delapena@gmail.com): locales, planes y cobros. */
export default function Locales() {
  const nav = useNavigate()
  useTitle('Locales · Sanguchería QR')
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [data, setData] = useState<AdminOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'todos' | 'pro' | 'gratis' | 'activos' | 'inactivos'>('todos')
  const [q, setQ] = useState('')

  useEffect(() => {
    store.getSession().then(async (s) => {
      if (!s) return nav('/login', { replace: true })
      const ok = await store.isAdmin()
      setAllowed(ok)
      if (ok) setData(await store.adminOverview())
    }).catch((e) => setError((e as Error).message))
  }, [nav])

  const rows = useMemo(() => {
    if (!data) return []
    const text = q.trim().toLowerCase()
    return data.shops.filter((r) => {
      if (filter === 'pro' && !r.pro) return false
      if (filter === 'gratis' && r.pro) return false
      if (filter === 'activos' && !isActive(r)) return false
      if (filter === 'inactivos' && isActive(r)) return false
      return !text || [r.name, r.slug, r.ownerEmail ?? ''].some((v) => v.toLowerCase().includes(text))
    })
  }, [data, filter, q])

  if (error) return <div className="grid min-h-dvh place-items-center px-6 text-center text-red-800">{error}</div>
  if (allowed === null || (allowed && !data)) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>
  if (!allowed)
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-display text-2xl font-bold">Esta página es solo para el administrador</p>
          <Link to="/admin" className="mt-3 inline-block font-semibold underline underline-offset-4">Volver al panel</Link>
        </div>
      </div>
    )

  const t = data!.totals
  const stats: { label: string; value: string; sub?: string }[] = [
    { label: 'Mercado Pago este mes', value: money(t.mpThisMonth), sub: `${t.mpPaymentsThisMonth} ${t.mpPaymentsThisMonth === 1 ? 'pago' : 'pagos'} · ${money(t.mpTotal)} en total` },
    { label: 'Locales', value: String(t.shops), sub: `${t.newThisMonth} nuevos este mes` },
    { label: 'Pro', value: String(t.pro), sub: `${t.forever} para siempre · ${t.shops - t.pro} gratis` },
    { label: 'Activos', value: String(t.active), sub: 'con pedidos en los últimos 7 días' },
  ]

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin" className="-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
          <Icon name="back" /> Panel
        </Link>
        <Link to="/admin/codigos" className="text-sm font-semibold underline underline-offset-4">Códigos de regalo</Link>
      </div>
      <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight">Locales</h1>
      <p className="mt-1 text-muted">Todo Sanguchería QR de un vistazo. Solo lo ves vos.</p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className={`rounded-3xl p-5 ring-1 ${i === 0 ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line'}`}>
            <p className={`text-xs font-semibold uppercase tracking-widest ${i === 0 ? 'text-paper/60' : 'text-muted'}`}>{s.label}</p>
            <p className="mt-2 font-display text-3xl font-extrabold tabular-nums">{s.value}</p>
            {s.sub && <p className={`mt-1 text-xs ${i === 0 ? 'text-paper/70' : 'text-muted'}`}>{s.sub}</p>}
          </div>
        ))}
      </div>
      {t.referralsRewarded > 0 && (
        <p className="mt-3 text-sm text-muted">{t.referralsRewarded} {t.referralsRewarded === 1 ? 'local llegó invitado y pagó' : 'locales llegaron invitados y pagaron'}.</p>
      )}

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Locales <span className="text-base font-semibold text-muted">· {rows.length}</span></h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar local o email"
              aria-label="Buscar"
              className="w-52 rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-line outline-none focus:ring-ink"
            />
            <div className="flex rounded-xl bg-card p-1 ring-1 ring-line" role="group" aria-label="Filtrar">
              {(['todos', 'pro', 'gratis', 'activos', 'inactivos'] as const).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted capitalize aria-pressed:bg-ink aria-pressed:text-paper">
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-card px-4 py-6 text-center text-muted ring-1 ring-line">No hay locales con ese filtro.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                  <th className="px-4 py-3 font-semibold">Local</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 text-right font-semibold">Pedidos del mes</th>
                  <th className="px-4 py-3 font-semibold">Último pedido</th>
                  <th className="px-4 py-3 font-semibold">Alta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">
                      <a href={`/p/${r.slug}`} target="_blank" rel="noreferrer" className="font-semibold hover:underline">{r.name}</a>
                      <p className="text-xs text-muted">{r.ownerEmail ?? 'sin dueño'}{r.referredBy && <> · invitado por {r.referredBy}</>}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.pro ? 'bg-ink text-paper' : 'bg-ink/10 text-ink'}`}>{planLabel(r)}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{r.ordersThisMonth}</td>
                    <td className="px-4 py-3">
                      {r.lastOrderAt ? (
                        <span className="inline-flex items-center gap-2">
                          <span className={`size-2 rounded-full ${isActive(r) ? 'bg-emerald-500' : 'bg-ink/20'}`} aria-hidden />
                          {ago(r.lastOrderAt)}
                        </span>
                      ) : (
                        <span className="text-muted">Sin pedidos recientes</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{r.createdAt ? date(r.createdAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="font-display text-xl font-bold">Últimos movimientos</h2>
        {data!.payments.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-card px-4 py-6 text-center text-muted ring-1 ring-line">Todavía no hay pagos.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
            {data!.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{p.shopName}</p>
                  <p className="text-xs text-muted">
                    {PAY_KIND[p.kind ?? 'simulated']}
                    {p.kind === 'code' && p.code && <> · {p.code}</>}
                    {p.kind === 'referral' && p.referral && <> · con {p.referral}</>}
                    {p.paidAt && <> · {date(p.paidAt)}</>}
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{p.amount > 0 ? money(p.amount) : 'Regalo'}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
