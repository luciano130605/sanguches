import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import type { GiftCode } from '../lib/plans'
import { Button, Field, Icon, inputClass } from '../components/ui'

const DURATIONS: { label: string; months: number | null }[] = [
  { label: '1 mes', months: 1 },
  { label: '3 meses', months: 3 },
  { label: '6 meses', months: 6 },
  { label: '12 meses', months: 12 },
  { label: 'Para siempre', months: null },
]
const fmt = (iso: string) => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const durationLabel = (m: number | null) => (m === null ? 'Para siempre' : `${m} ${m === 1 ? 'mes' : 'meses'}`)

/** Solo para el administrador (luciano.delapena@gmail.com): crear y ver códigos de regalo de Pro. */
export default function Codigos() {
  const nav = useNavigate()
  useTitle('Códigos de regalo · Sanguchería QR')
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [codes, setCodes] = useState<GiftCode[]>([])
  const [months, setMonths] = useState<number | null>(1)
  const [count, setCount] = useState(1)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string[]>([])
  const [copied, setCopied] = useState<string | null>(null)
  const [filter, setFilter] = useState<'todos' | 'libres' | 'usados'>('todos')

  const load = () => store.listCodes().then(setCodes).catch((e) => setError((e as Error).message))

  useEffect(() => {
    store.getSession().then(async (s) => {
      if (!s) return nav('/login', { replace: true })
      const ok = await store.isAdmin()
      setAllowed(ok)
      if (ok) await load()
    }).catch((e) => setError((e as Error).message))
  }, [nav]) // eslint-disable-line react-hooks/exhaustive-deps

  async function create(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setFresh(await store.createCodes({ months, count, note }))
      setNote('')
      await load()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(text)
    setTimeout(() => setCopied(null), 1500)
  }

  async function disable(code: string) {
    if (!confirm(`¿Desactivar ${code}? Ya no se va a poder canjear.`)) return
    try {
      await store.disableCode(code)
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (allowed === null) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>
  if (!allowed)
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-display text-2xl font-bold">Esta página es solo para el administrador</p>
          <Link to="/admin" className="mt-3 inline-block font-semibold underline underline-offset-4">Volver al panel</Link>
        </div>
      </div>
    )

  const shown = codes.filter((c) => filter === 'todos' || (filter === 'libres' ? !c.usedAt && !c.disabled : !!c.usedAt))
  const free = codes.filter((c) => !c.usedAt && !c.disabled).length

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin" className="-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
          <Icon name="back" /> Panel
        </Link>
        <Link to="/admin/locales" className="text-sm font-semibold underline underline-offset-4">Locales</Link>
      </div>
      <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight">Códigos de regalo</h1>
      <p className="mt-1 text-muted">Cada código pasa un local a Pro y sirve una sola vez. Se canjea en Panel → Plan.</p>

      <form onSubmit={create} className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-line">
        <h2 className="font-display text-xl font-bold">Crear códigos</h2>
        <p className="mt-4 text-sm font-medium">Duración de Pro</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Duración">
          {DURATIONS.map((d) => (
            <button
              key={d.label}
              type="button"
              aria-pressed={months === d.months}
              onClick={() => setMonths(d.months)}
              className="rounded-xl px-4 py-2 text-sm font-semibold ring-1 ring-line aria-pressed:bg-ink aria-pressed:text-paper aria-pressed:ring-ink"
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-[8rem_1fr]">
          <Field label="Cantidad">
            <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className={inputClass} />
          </Field>
          <Field label="Nota (para vos)" hint="Ej. “Para Don Tito”, “Sorteo de Instagram”.">
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} className={inputClass} placeholder="Opcional" />
          </Field>
        </div>
        <Button type="submit" disabled={busy} className="mt-5">
          {busy ? 'Creando…' : `Crear ${count} ${count === 1 ? 'código' : 'códigos'} · ${durationLabel(months)}`}
        </Button>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

        {fresh.length > 0 && (
          <div className="mt-5 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold text-emerald-900">Listos para regalar</p>
              <button type="button" onClick={() => copy(fresh.join('\n'))} className="text-sm font-semibold text-emerald-900 underline underline-offset-4">
                {copied === fresh.join('\n') ? '¡Copiados!' : 'Copiar todos'}
              </button>
            </div>
            <ul className="mt-2 flex flex-wrap gap-2">
              {fresh.map((c) => (
                <li key={c}>
                  <button type="button" onClick={() => copy(c)} className="rounded-lg bg-white px-3 py-1.5 font-mono text-sm font-bold tracking-wider ring-1 ring-emerald-200">
                    {copied === c ? '¡Copiado!' : c}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Todos los códigos <span className="text-base font-semibold text-muted">· {free} sin usar</span></h2>
          <div className="flex rounded-xl bg-card p-1 ring-1 ring-line" role="group" aria-label="Filtrar">
            {(['todos', 'libres', 'usados'] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted capitalize aria-pressed:bg-ink aria-pressed:text-paper">
                {f === 'libres' ? 'Sin usar' : f}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-card px-4 py-6 text-center text-muted ring-1 ring-line">No hay códigos todavía.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                  <th className="px-4 py-3 font-semibold">Código</th>
                  <th className="px-4 py-3 font-semibold">Duración</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                  <th className="px-4 py-3 font-semibold">Nota</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((c) => (
                  <tr key={c.code}>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => copy(c.code)} title="Copiar" className="font-mono font-bold tracking-wider">
                        {copied === c.code ? '¡Copiado!' : c.code}
                      </button>
                    </td>
                    <td className="px-4 py-3">{durationLabel(c.months)}</td>
                    <td className="px-4 py-3">
                      {c.usedAt ? (
                        <span><span className="font-semibold text-emerald-700">Usado</span> por {c.usedByShopName} · {fmt(c.usedAt)}</span>
                      ) : c.disabled ? (
                        <span className="text-muted">Desactivado</span>
                      ) : (
                        <span className="font-semibold">Sin usar</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{c.note}</td>
                    <td className="px-4 py-3 text-right">
                      {!c.usedAt && !c.disabled && (
                        <button type="button" onClick={() => disable(c.code)} className="text-sm font-semibold text-red-700 hover:underline">Desactivar</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
