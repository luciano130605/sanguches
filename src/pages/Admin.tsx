import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import { resetDemo } from '../lib/localStore'
import type { Catalog } from '../lib/types'
import { isValidSlug, slugify } from '../lib/format'
import { useNow, useTitle } from '../lib/hooks'
import { closingTime, nextOpening, openBySchedule, scheduleOf } from '../lib/hours'
import { Button, Field, Icon, ShopLogo, inputClass, type IconName } from '../components/ui'
import ArmadoTab from '../components/ArmadoTab'
import LocalTab from '../components/LocalTab'
import QrTab from '../components/QrTab'
import OpinionesTab from '../components/OpinionesTab'
import { ProLocked } from '../components/ProGate'
import DeleteAccount from '../components/DeleteAccount'
import TvSettingsPanel from '../components/TvSettingsPanel'
import SettingsButton from '../components/SettingsButton'
import PlanTab from '../components/PlanTab'

type Tab = 'armado' | 'opiniones' | 'local' | 'qr' | 'plan'
const TABS: { id: Tab; label: string }[] = [
  { id: 'armado', label: 'Ingredientes y precios' },
  { id: 'opiniones', label: 'Opiniones' },
  { id: 'local', label: 'Local' },
  { id: 'qr', label: 'QR y llamador' },
  { id: 'plan', label: 'Plan' },
]

export default function Admin() {
  const nav = useNavigate()
  const [state, setState] = useState<'loading' | 'onboarding' | 'ready'>('loading')
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get('tab') === 'plan' ? 'plan' : 'armado'))
  const [toast, setToast] = useState<string | null>(null)
  const now = useNow(30_000)
  const [isAdmin, setIsAdmin] = useState(false)
  const [unverified, setUnverified] = useState<string | null>(null)
  const [resent, setResent] = useState<'idle' | 'sending' | 'sent'>('idle')
  useEffect(() => { if (!store.demo) store.isAdmin().then(setIsAdmin).catch(() => {}) }, [])

  useTitle(state === 'onboarding' ? 'Sumá tu local' : catalog ? `Panel · ${catalog.shop.name}` : 'Panel')

  const onError = useCallback((err: unknown) => setToast((err as Error)?.message || 'Algo salió mal'), [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const load = useCallback(async () => {
    const session = await store.getSession()
    if (!session) return nav('/login', { replace: true })
    setUnverified(session.emailVerified === false ? session.email : null)
    const s = await store.getMyShop()
    if (!s) return setState('onboarding')
    setCatalog(await store.getCatalog(s.id))
    setState('ready')
  }, [nav])

  useEffect(() => { load().catch(onError) }, [load, onError])

  if (state === 'loading') return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>
  if (state === 'onboarding') return <Onboarding onDone={() => load().catch(onError)} />
  if (!catalog) return null

  const { shop } = catalog

  function setOpen(isOpen: boolean) {
    setCatalog((c) => (c ? { ...c, shop: { ...c.shop, isOpen } } : c))
    store.updateShop(shop.id, { isOpen }).catch(onError)
  }

  return (
    <div style={{ ['--accent' as string]: shop.accent }} className="min-h-dvh">
      {store.demo && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-ink px-4 py-2 text-center text-xs text-paper/80">
          <span>Modo demo: sin base de datos. Con <code>npm run dev</code> los datos se comparten entre la compu y los celulares de la misma WiFi.</span>
          <button
            className="font-semibold text-paper underline underline-offset-2"
            onClick={async () => { if (confirm('¿Borrar todo (incluidos los pedidos) y volver al ejemplo?')) { await resetDemo(); location.reload() } }}
          >
            Reiniciar ejemplo
          </button>
        </div>
      )}

      {unverified && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-50 px-4 py-2.5 text-center text-sm text-amber-900">
          <span>Confirmá tu email: te mandamos un link a <b>{unverified}</b>.</span>
          {resent === 'sent' ? (
            <span className="font-semibold">Te lo mandamos de nuevo.</span>
          ) : (
            <button
              disabled={resent === 'sending'}
              className="font-semibold underline underline-offset-2 disabled:opacity-60"
              onClick={async () => {
                setResent('sending')
                try { await store.resendVerification(); setResent('sent') } catch (e) { setResent('idle'); onError(e) }
              }}
            >
              {resent === 'sending' ? 'Mandando…' : 'Reenviar'}
            </button>
          )}
        </div>
      )}

      <header className="border-b border-line">
        <div className="mx-auto max-w-3xl px-5 pt-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              {shop.logoUrl && <ShopLogo url={shop.logoUrl} name={shop.name} className="size-12 rounded-xl" />}
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted">
                  Panel
                  {!store.demo && (
                    <button
                      onClick={() => setTab('plan')}
                      title="Ver tu plan"
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${shop.pro ? 'bg-ink text-paper' : 'bg-ink/10 text-ink hover:bg-ink/15'}`}
                    >
                      {shop.pro ? 'Plan Pro' : 'Plan Gratis'}
                    </button>
                  )}
                </p>
                <h1 className="truncate font-display text-3xl font-extrabold tracking-tight">{shop.name}</h1>
              </div>
            </div>
            {scheduleOf(shop).auto ? (
              <AutoStatus open={openBySchedule(scheduleOf(shop), now)} closes={closingTime(scheduleOf(shop), now)} opens={nextOpening(scheduleOf(shop), now)} onClick={() => setTab('local')} />
            ) : (
              <button
                onClick={() => setOpen(!shop.isOpen)}
                role="switch"
                aria-checked={shop.isOpen}
                className={`flex items-center gap-2.5 rounded-full py-2 pr-4 pl-2 text-sm font-bold transition ${
                  shop.isOpen ? 'bg-emerald-600 text-white' : 'bg-ink/10 text-ink'
                }`}
              >
                <span className={`relative h-6 w-10 rounded-full transition ${shop.isOpen ? 'bg-white/30' : 'bg-ink/20'}`}>
                  <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition ${shop.isOpen ? 'translate-x-4' : ''}`} />
                </span>
                {shop.isOpen ? 'Abierto · tomando pedidos' : 'Cerrado'}
              </button>
            )}
          </div>

          <nav className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Pantallas">
            {[
              { to: '/caja', label: 'Caja', desc: 'Cobrar pedidos', icon: 'cashier' },
              { to: '/cocina', label: 'Cocina', desc: 'Preparar', icon: 'chef' },
              { to: `/llamador/${shop.slug}`, label: 'Llamador', desc: 'Para la tele', icon: 'tv' },
              { to: `/p/${shop.slug}`, label: 'Ver como cliente', desc: 'Lo que abre el QR', icon: 'phone' },
            ].map((l) => (
              <Link key={l.to} to={l.to} target="_blank" className="group rounded-2xl bg-card px-4 py-3 ring-1 ring-line hover:ring-muted/50">
                <span className="flex items-center justify-between">
                  <Icon name={l.icon as IconName} className="size-6 text-[var(--accent)]" />
                  <Icon name="ext" className="size-3.5 text-muted group-hover:text-ink" />
                </span>
                <span className="mt-2 block font-semibold">{l.label}</span>
                <span className="text-xs text-muted">{l.desc}</span>
              </Link>
            ))}
          </nav>

          <div className="mt-2 flex items-end justify-between gap-4">
            <nav className="no-scrollbar flex gap-6 overflow-x-auto" aria-label="Secciones">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  aria-current={tab === t.id ? 'page' : undefined}
                  className="-mb-px shrink-0 border-b-2 border-transparent pt-5 pb-3 text-sm font-semibold text-muted aria-[current]:border-ink aria-[current]:text-ink"
                >
                  {t.label}
                </button>
              ))}
            </nav>
            {!store.demo && (
              <div className="flex shrink-0 items-center gap-1">
                {isAdmin && (
                  <>
                    <Link to="/admin/locales" className="mb-1.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-ink/5">Locales</Link>
                    <Link to="/admin/codigos" className="mb-1.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-ink/5">Códigos</Link>
                  </>
                )}
                <SettingsButton catalog={catalog} setCatalog={setCatalog} onError={onError} />
                <DeleteAccount shopName={shop.name} />
                <Button variant="ghost" className="mb-1.5" onClick={() => store.signOut().then(() => nav('/'))}>Salir</Button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        {tab === 'armado' && <ArmadoTab catalog={catalog} setCatalog={setCatalog} onError={onError} />}
        {tab === 'opiniones' && (shop.pro || store.demo
          ? <OpinionesTab shopId={shop.id} />
          : <ProLocked title="Opiniones de tus clientes" text="Con Pro, cuando el cliente recibe su pedido puede calificarlo con estrellas y un comentario, y vos ves todas las opiniones acá." onGoPro={() => setTab('plan')} />)}
        {tab === 'local' && <LocalTab catalog={catalog} setCatalog={setCatalog} onError={onError} onGoPro={store.demo ? undefined : () => setTab('plan')} />}
        {tab === 'plan' && <PlanTab shop={shop} onError={onError} onPlanChange={() => load().catch(onError)} />}
        {tab === 'qr' && (
          <>
            <QrTab shop={shop} />
            <TvSettingsPanel catalog={catalog} setCatalog={setCatalog} onError={onError} />
          </>
        )}
      </main>

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-sm text-paper shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}

function Onboarding({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const finalSlug = touched ? slug : slugify(name)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!isValidSlug(finalSlug)) return setError('El link tiene que tener entre 3 y 40 letras, números o guiones.')
    setLoading(true)
    try {
      if (!(await store.isSlugAvailable(finalSlug))) throw new Error('Ese link ya está en uso, probá con otro.')
      await store.createShop({ name: name.trim(), slug: finalSlug })
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Sumá tu local</h1>
        <p className="text-muted">Después cargás los ingredientes y los precios.</p>
        <Field label="Nombre del local">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Sanguchería Don Tito" />
        </Field>
        <Field label="Link para pedir" hint={`${location.origin}/p/${finalSlug || '…'}`}>
          <input value={finalSlug} onChange={(e) => { setTouched(true); setSlug(slugify(e.target.value)) }} className={inputClass} />
        </Field>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <Button type="submit" disabled={loading || !name.trim()} className="w-full">{loading ? 'Creando…' : 'Crear local'}</Button>
      </form>
    </div>
  )
}

/** Con horario automático: el estado se muestra solo (no hay botón). */
function AutoStatus({ open, closes, opens, onClick }: { open: boolean; closes: string | null; opens: string | null; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title="Horario automático · tocá para cambiarlo"
      className={`flex items-center gap-2 rounded-full py-2 pr-4 pl-3 text-sm font-bold ${open ? 'bg-emerald-600 text-white' : 'bg-ink/10 text-ink'}`}
    >
      <Icon name="clock" className="size-4" />
      {open ? `Abierto · cierra ${closes}` : `Cerrado${opens ? ` · abre ${opens.replace(' a las ', ' ')}` : ''}`}
      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${open ? 'bg-white/20' : 'bg-ink/10'}`}>Auto</span>
    </button>
  )
}
