import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Order, OrderLine } from '../lib/types'
import { minutesSince } from '../lib/pricing'
import { useNow, useTitle } from '../lib/hooks'
import { useStaff } from '../lib/useStaff'
import { prepSummary } from '../lib/prep'
import { Icon, LiveBadge } from '../components/ui'

const TABLET_KEY = 'sanguche:cocina-tablet'
const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

/** Pantalla oscura para la cocina: solo pedidos ya cobrados, el más viejo primero. */
export default function Cocina() {
  const { shop, orders, error, setStatus, live } = useStaff()
  const now = useNow(20_000)
  useTitle(shop ? `Cocina · ${shop.name}` : 'Cocina')
  const [tablet, setTablet] = useState(() => {
    const saved = localStorage.getItem(TABLET_KEY)
    return saved === null ? isTouch() : saved === '1'
  })
  const [undo, setUndo] = useState<Order | null>(null)

  function toggleTablet() {
    const v = !tablet
    setTablet(v)
    try { localStorage.setItem(TABLET_KEY, v ? '1' : '0') } catch { /* sin espacio */ }
  }

  function markReady(o: Order) {
    setStatus(o.id, 'ready')
    setUndo(o)
  }

  // El aviso de "Deshacer" dura unos segundos.
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(t)
  }, [undo])

  // La tablet no se apaga sola mientras está la cocina abierta.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<typeof lock> } }).wakeLock
    const get = () => { if (wl && document.visibilityState === 'visible') wl.request('screen').then((l) => { lock = l }).catch(() => {}) }
    get()
    document.addEventListener('visibilitychange', get)
    return () => { document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}) }
  }, [])

  if (!shop) return <div className="grid min-h-dvh place-items-center bg-kitchen text-white/60">Cargando…</div>

  const cooking = orders
    .filter((o) => o.status === 'paid')
    .sort((a, b) => (a.paidAt ?? '').localeCompare(b.paidAt ?? ''))
  const recent = orders
    .filter((o) => o.status === 'ready')
    .sort((a, b) => (b.readyAt ?? '').localeCompare(a.readyAt ?? ''))
    .slice(0, 6)

  return (
    <div style={{ ['--accent' as string]: shop.accent }} className="flex min-h-dvh flex-col bg-kitchen text-white">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 px-5 py-3">
        <p className={`flex items-center gap-2 font-display font-bold ${tablet ? 'text-3xl' : 'text-2xl'}`}>
          <Icon name="chef" className={tablet ? 'size-8' : 'size-7'} /> Cocina{' '}
          <span className="text-white/40 tabular-nums">· {cooking.length} en preparación</span>
        </p>
        <div className="flex items-center gap-2 sm:gap-4">
          <LiveBadge live={live} dark />
          <HeaderButton onClick={toggleTablet} pressed={tablet}>
            <Icon name="tablet" className="size-5" /> Modo tablet
          </HeaderButton>
          <HeaderButton
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
          >
            <Icon name="fullscreen" className="size-5" /> <span className="hidden sm:inline">Pantalla completa</span>
          </HeaderButton>
          <Link to="/admin" className="text-sm font-semibold text-white/50 underline underline-offset-4">Panel</Link>
        </div>
      </header>
      {error && <p className="bg-red-900/60 px-5 py-2 text-center text-sm">{error}</p>}

      <div className={`flex-1 ${tablet ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
        <main className={tablet ? 'p-4 sm:p-5' : 'p-5'}>
          {tablet && cooking.length > 0 && (
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-white/40">
              <Icon name="next" className="size-4" /> Deslizá un pedido hacia la derecha para marcarlo listo
            </p>
          )}
          {cooking.length === 0 ? (
            <p className={`grid min-h-[50dvh] place-items-center text-center text-white/40 ${tablet ? 'text-2xl' : 'text-xl'}`}>
              Sin pedidos pendientes. Cuando la caja cobre uno, aparece acá.
            </p>
          ) : (
            <ul className={`grid gap-4 ${tablet ? '[grid-template-columns:repeat(auto-fill,minmax(340px,1fr))]' : '[grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]'}`}>
              {cooking.map((o) => (
                <li key={o.id}>
                  <SwipeToDone enabled={tablet} onDone={() => markReady(o)}>
                    <OrderCard order={o} mins={minutesSince(o.paidAt, now)} tablet={tablet} onReady={() => markReady(o)} />
                  </SwipeToDone>
                </li>
              ))}
            </ul>
          )}

          {recent.length > 0 && (
            <section className="mt-10">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-white/40">Recién terminados</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {recent.map((o) => (
                  <li key={o.id} className={`flex items-center gap-2 rounded-xl bg-white/5 pr-1.5 pl-3 ${tablet ? 'py-2 text-lg' : 'py-1.5'}`}>
                    <span className="font-bold tabular-nums">#{o.number}</span>
                    <span className="text-white/60">{o.customerName}</span>
                    <button
                      onClick={() => setStatus(o.id, 'paid')}
                      className={`flex items-center gap-1 rounded-lg font-semibold text-white/50 hover:bg-white/10 hover:text-white ${tablet ? 'px-3 py-2 text-sm' : 'px-2 py-1 text-xs'}`}
                    >
                      <Icon name="undo" className="size-3.5" /> Deshacer
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>

        {tablet && cooking.length > 0 && <PrepPanel orders={cooking} />}
      </div>

      {undo && (
        <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center px-4" role="status">
          <div className="flex items-center gap-4 rounded-2xl bg-white py-2 pr-2 pl-5 text-lg font-semibold text-ink shadow-2xl">
            <span><span className="tabular-nums">#{undo.number}</span> {undo.customerName} · listo</span>
            <button
              onClick={() => { setStatus(undo.id, 'paid'); setUndo(null) }}
              className="flex items-center gap-1.5 rounded-xl bg-ink px-4 py-3 font-bold text-paper"
            >
              <Icon name="undo" className="size-5" /> Deshacer
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function HeaderButton({ onClick, pressed, children }: { onClick: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={pressed}
      className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-white/60 ring-1 ring-white/15 hover:text-white aria-pressed:bg-white aria-pressed:text-ink aria-pressed:ring-white"
    >
      {children}
    </button>
  )
}

function OrderCard({ order: o, mins, tablet, onReady }: { order: Order; mins: number; tablet: boolean; onReady: () => void }) {
  const late = mins >= 10
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-card text-ink">
      <div className={`flex items-baseline justify-between gap-3 px-4 ${tablet ? 'py-4' : 'py-3'} ${late ? 'bg-red-600 text-white' : 'bg-ink text-paper'}`}>
        <span className={`font-display leading-none font-extrabold tabular-nums ${tablet ? 'text-6xl' : 'text-4xl'}`}>#{o.number}</span>
        <span className={`min-w-0 flex-1 truncate font-semibold ${tablet ? 'text-2xl' : 'text-lg'}`}>{o.customerName}</span>
        <span className={`flex items-center gap-1 font-semibold tabular-nums opacity-80 ${tablet ? 'text-lg' : 'text-sm'}`}>
          <Icon name="clock" className={tablet ? 'size-5' : 'size-3.5'} />{mins} min
        </span>
      </div>
      <ul className="flex-1 divide-y divide-line px-4">
        {o.lines.map((l, i) => <KitchenLine key={i} line={l} tablet={tablet} />)}
      </ul>
      {o.note && (
        <p className={`mx-4 mb-3 flex items-start gap-2 rounded-lg bg-amber-200 px-3 py-2 font-semibold text-amber-950 ${tablet ? 'text-xl' : ''}`}>
          <Icon name="alert" className="mt-0.5 size-5 shrink-0" />{o.note}
        </p>
      )}
      <button
        onClick={onReady}
        className={`m-3 mt-0 flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] font-bold text-white active:scale-[.99] ${tablet ? 'py-7 text-3xl' : 'py-4 text-lg'}`}
      >
        <Icon name="done" className={tablet ? 'size-9' : 'size-6'} /> Listo
      </button>
    </div>
  )
}

/**
 * Deslizar hacia la derecha para marcar listo. Detrás aparece "Listo" en verde.
 * El desplazamiento vertical sigue funcionando (para hacer scroll en la tablet).
 */
function SwipeToDone({ enabled, onDone, children }: { enabled: boolean; onDone: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; id: number; dragging: boolean } | null>(null)
  const [dx, setDx] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const width = () => ref.current?.offsetWidth ?? 300
  const THRESHOLD = 0.35

  if (!enabled) return <>{children}</>

  const progress = Math.min(1, dx / (width() * THRESHOLD))

  return (
    <div className="relative h-full touch-pan-y overflow-hidden rounded-2xl select-none">
      <div
        aria-hidden
        className="absolute inset-0 flex items-center rounded-2xl bg-emerald-600 pl-8 font-display text-3xl font-extrabold text-white"
        style={{ opacity: dx > 0 ? 0.35 + 0.65 * progress : 0 }}
      >
        <span className="mr-3" style={{ transform: `scale(${0.8 + 0.4 * progress})` }}><Icon name="done" className="size-10" /></span> Listo
      </div>
      <div
        ref={ref}
        className="relative h-full"
        style={{
          transform: `translateX(${dx}px)`,
          transition: start.current?.dragging ? 'none' : 'transform 200ms ease',
          opacity: leaving ? 0 : 1,
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button') || leaving) return
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, dragging: false }
        }}
        onPointerMove={(e) => {
          const s = start.current
          if (!s || s.id !== e.pointerId) return
          const ddx = e.clientX - s.x
          const ddy = e.clientY - s.y
          if (!s.dragging) {
            if (Math.abs(ddy) > 12 && Math.abs(ddy) > Math.abs(ddx)) { start.current = null; return } // es scroll
            if (ddx < 10) return
            s.dragging = true
            ref.current?.setPointerCapture(e.pointerId)
          }
          setDx(Math.max(0, ddx))
        }}
        onPointerUp={() => {
          const s = start.current
          start.current = null
          if (!s?.dragging) return
          if (dx > width() * THRESHOLD) {
            setLeaving(true)
            setDx(width() * 1.1)
            setTimeout(onDone, 180)
          } else {
            setDx(0)
          }
        }}
        onPointerCancel={() => { start.current = null; setDx(0) }}
      >
        {children}
      </div>
    </div>
  )
}

/** "Para preparar": todo lo que hay que hacer, sumado entre los pedidos en preparación. */
function PrepPanel({ orders }: { orders: Order[] }) {
  const s = prepSummary(orders)
  return (
    <aside className="border-t border-white/10 bg-black/20 p-5 lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto lg:border-t-0 lg:border-l" aria-label="Para preparar">
      <h2 className="flex items-baseline justify-between font-display text-2xl font-bold">
        Para preparar
        <span className="text-lg text-white/50 tabular-nums">{s.sandwiches} {s.sandwiches === 1 ? 'sánguche' : 'sánguches'}</span>
      </h2>
      <div className="mt-4 space-y-5">
        {s.groups.map((g) => (
          <section key={g.name}>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-white/40">{g.name}</h3>
            <ul className="mt-1.5 space-y-1">
              {g.items.map((i) => <PrepItem key={i.name} name={i.name} count={i.count} />)}
            </ul>
          </section>
        ))}
        {s.extras.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-white/40">Acompañamientos</h3>
            <ul className="mt-1.5 space-y-1">
              {s.extras.map((i) => <PrepItem key={i.name} name={i.name} count={i.count} />)}
            </ul>
          </section>
        )}
      </div>
    </aside>
  )
}

function PrepItem({ name, count }: { name: string; count: number }) {
  return (
    <li className="flex items-center justify-between gap-3 text-xl">
      <span className="font-medium">{name}</span>
      <span className="grid min-w-11 place-items-center rounded-lg bg-white/10 px-2 py-0.5 font-display font-extrabold tabular-nums">×{count}</span>
    </li>
  )
}

function KitchenLine({ line, tablet }: { line: OrderLine; tablet: boolean }) {
  const who = line.who && (
    <p className={`mb-0.5 inline-block rounded-md bg-ink px-2 py-0.5 font-bold text-paper ${tablet ? 'text-base' : 'text-xs'}`}>Para {line.who}</p>
  )
  if (line.type === 'product')
    return (
      <li className={`py-3 font-semibold ${tablet ? 'text-2xl' : 'text-lg'}`}>
        {who && <div>{who}</div>}
        <span className="tabular-nums">{line.qty} ×</span> {line.name}
      </li>
    )
  // Agrupamos por paso: "Pan: Francés", "Salsas: Mayonesa, Alioli".
  const byGroup = new Map<string, string[]>()
  for (const o of line.options) byGroup.set(o.group, [...(byGroup.get(o.group) ?? []), o.name])
  return (
    <li className="py-3">
      {who}
      {line.type === 'combo' && (
        <p className={`font-bold uppercase tracking-wide text-[var(--accent)] ${tablet ? 'text-base' : 'text-sm'}`}>{line.name}</p>
      )}
      <p className={`font-bold ${tablet ? 'text-2xl' : 'text-lg'}`}>
        {line.qty > 1 && <span className="tabular-nums">{line.qty} × </span>}
        {line.preset ?? 'Sánguche armado'}
      </p>
      <dl className={`mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 ${tablet ? 'text-xl' : 'text-[15px]'}`}>
        {[...byGroup].map(([g, names]) => (
          <div key={g} className="contents">
            <dt className="text-muted">{g}</dt>
            <dd className="font-medium">{names.join(', ')}</dd>
          </div>
        ))}
      </dl>
      {line.type === 'combo' && line.products.length > 0 && (
        <p className={`mt-2 font-semibold ${tablet ? 'text-xl' : 'text-[15px]'}`}>+ {line.products.join(' + ')}</p>
      )}
    </li>
  )
}
