import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { store } from '../lib/store'
import type { Catalog, Shop } from '../lib/types'
import { isValidSlug, slugify } from '../lib/format'
import { Button, Field, Icon, ShopLogo, inputClass } from './ui'
import { prepareLogo } from '../lib/image'
import { cleanGoogleReview, cleanInstagram } from '../lib/social'
import ScheduleEditor from './ScheduleEditor'
import ProGate from './ProGate'
import { scheduleOf } from '../lib/hours'

const ACCENTS = ['#d9480f', '#c92a2a', '#2b8a3e', '#1864ab', '#e67700', '#1d1a17']

type Props = {
  catalog: Catalog
  setCatalog: Dispatch<SetStateAction<Catalog | null>>
  onError: (e: unknown) => void
  onGoPro?: () => void
}

export default function LocalTab({ catalog, setCatalog, onError, onGoPro }: Props) {
  const pro = store.demo || !!catalog.shop.pro
  const [form, setForm] = useState<Shop>(() => ({ ...catalog.shop, schedule: scheduleOf(catalog.shop) }))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [slugError, setSlugError] = useState<string | null>(null)

  const set = <K extends keyof Shop>(k: K, v: Shop[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSlugError(null)
    if (!isValidSlug(form.slug)) return setSlugError('Entre 3 y 40 letras, números o guiones.')
    const ig = cleanInstagram(form.instagram ?? '')
    if (ig === null) return onError(new Error('El usuario de Instagram no es válido. Poné solo el usuario, por ejemplo @dontito.'))
    const g = cleanGoogleReview(form.googleReviewUrl ?? '')
    if (g === null) return onError(new Error('El link de reseñas tiene que ser un link de Google (por ejemplo https://g.page/r/…).'))
    form.instagram = ig
    form.googleReviewUrl = g
    setSaving(true)
    try {
      if (form.slug !== catalog.shop.slug && !(await store.isSlugAvailable(form.slug, form.id))) {
        setSlugError('Ese link ya está en uso.')
        return
      }
      // isOpen y basePrice se manejan desde otros lados: no los pisamos.
      const { id, isOpen: _o, basePrice: _b, logoUrl: _l, tv: _tv, muted: _m, clientSound: _cs, clientVibrate: _cv, plan: _p, planUntil: _pu, planCycle: _pc, pro: _pro, ...patch } = form
      await store.updateShop(id, patch)
      setCatalog((c) => (c ? { ...c, shop: { ...c.shop, ...patch } } : c))
      setSaved(true)
    } catch (err) {
      onError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="max-w-lg space-y-5" style={{ ['--accent' as string]: form.accent }}>
      <LogoField catalog={catalog} setCatalog={setCatalog} onError={onError} accent={form.accent} />
      <Field label="Nombre del local">
        <input required value={form.name} onChange={(e) => set('name', e.target.value)} className={inputClass} />
      </Field>
      <Field label="Bajada" hint="Aparece en la pantalla de bienvenida.">
        <input value={form.tagline} onChange={(e) => set('tagline', e.target.value)} className={inputClass} placeholder="Armalo como quieras" />
      </Field>
      <ProGate pro={pro} onGoPro={onGoPro} label="Tiempo estimado a tu medida">
      <Field
        label="Minutos por sánguche"
        hint="Para el tiempo estimado que ve el cliente. Se usa al principio del día; después se ajusta solo con los tiempos reales."
      >
        <input
          type="number"
          min={1}
          max={60}
          value={form.minutesPerSandwich ?? 4}
          onChange={(e) => set('minutesPerSandwich', Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
          className={`${inputClass} w-28 tabular-nums`}
        />
      </Field>
      </ProGate>
      <ProGate pro={pro} onGoPro={onGoPro} label="Abrir y cerrar solo según tu horario">
        <ScheduleEditor value={form.schedule!} onChange={(v) => set('schedule', v)} />
      </ProGate>
      <Field
        label="Mensaje cuando está cerrado"
        hint={pro && form.schedule?.auto ? 'Opcional. Con el horario automático, el cliente ya ve a qué hora abren.' : undefined}
      >
        <input value={form.closedMessage} onChange={(e) => set('closedMessage', e.target.value)} className={inputClass} placeholder="Abrimos de lunes a sábado de 11 a 16 h." />
      </Field>

      <ProGate pro={pro} onGoPro={onGoPro} label="El color de tu marca">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Color</legend>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENTS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              aria-pressed={form.accent === c}
              onClick={() => set('accent', c)}
              style={{ background: c }}
              className="size-9 rounded-full ring-offset-2 ring-offset-paper aria-pressed:ring-2 aria-pressed:ring-ink"
            />
          ))}
          <label className="relative size-9 cursor-pointer overflow-hidden rounded-full ring-1 ring-line" title="Otro color">
            <span className="grid size-full place-items-center bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] text-xs font-bold text-white">+</span>
            <input type="color" value={form.accent} onChange={(e) => set('accent', e.target.value)} className="absolute inset-0 opacity-0" />
          </label>
        </div>
      </fieldset>
      </ProGate>

      <ProGate pro={pro} onGoPro={onGoPro} label="Botones de Instagram y reseñas en Google">
      <fieldset className={pro ? 'space-y-4 rounded-2xl bg-card p-4 ring-1 ring-line' : 'space-y-4'}>
        <legend className="sr-only">Redes y reseñas</legend>
        <div>
          <p className="font-semibold">Redes y reseñas</p>
          <p className="text-sm text-muted">Aparecen como botones cuando el cliente recibe su pedido.</p>
        </div>
        <Field label="Instagram">
          <div className="flex items-center rounded-xl border border-line bg-paper focus-within:border-[var(--accent)]">
            <span className="pl-3 text-muted">@</span>
            <input
              value={(form.instagram ?? '').replace(/^@/, '')}
              onChange={(e) => set('instagram', e.target.value.trim())}
              className="w-full min-w-0 bg-transparent py-2.5 pr-3 pl-0.5 text-[15px] outline-none"
              placeholder="dontito.sangucheria"
              autoCapitalize="none"
            />
          </div>
        </Field>
        <Field
          label="Link para dejar reseña en Google"
          hint="En tu Perfil de Empresa de Google: “Pedir reseñas” → copiar el link (empieza con https://g.page/r/…)."
        >
          <input
            value={form.googleReviewUrl ?? ''}
            onChange={(e) => set('googleReviewUrl', e.target.value.trim())}
            className={inputClass}
            placeholder="https://g.page/r/…/review"
            inputMode="url"
          />
        </Field>
      </fieldset>
      </ProGate>

      <Field
        label="Link para pedir"
        hint={form.slug !== catalog.shop.slug ? 'Ojo: si cambiás el link, los QR que ya imprimiste dejan de funcionar.' : `${location.origin}/p/${form.slug}`}
      >
        <input value={form.slug} onChange={(e) => set('slug', slugify(e.target.value))} className={inputClass} />
      </Field>
      {slugError && <p className="text-sm text-red-700">{slugError}</p>}

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</Button>
        {saved && <span className="text-sm text-emerald-700">Guardado</span>}
      </div>
    </form>
  )
}

/** Subir, cambiar o quitar el logo. Se guarda al toque (no espera "Guardar cambios"). */
function LogoField({ catalog, setCatalog, onError, accent }: Props & { accent: string }) {
  const { shop } = catalog
  const [busy, setBusy] = useState(false)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const dataUrl = await prepareLogo(file)
      const logoUrl = await store.uploadLogo(shop.id, dataUrl)
      setCatalog((c) => (c ? { ...c, shop: { ...c.shop, logoUrl } } : c))
    } catch (e) {
      onError(e)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await store.removeLogo(shop.id)
      setCatalog((c) => (c ? { ...c, shop: { ...c.shop, logoUrl: null } } : c))
    } catch (e) {
      onError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">Logo</p>
      <div className="flex items-center gap-4" style={{ ['--accent' as string]: accent }}>
        <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-card ring-1 ring-line">
          <ShopLogo url={shop.logoUrl} name={shop.name} className="size-16" initialClass="text-3xl rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2">
            <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper ${busy ? 'pointer-events-none opacity-50' : ''}`}>
              <Icon name="download" className="size-4 rotate-180" />
              {busy ? 'Subiendo…' : shop.logoUrl ? 'Cambiar logo' : 'Subir logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                disabled={busy}
                onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }}
              />
            </label>
            {shop.logoUrl && (
              <Button variant="ghost" onClick={remove} disabled={busy}>Quitar</Button>
            )}
          </div>
          <p className="text-xs text-muted">Aparece en el menú, el comprobante, el cartel impreso y el llamador. Mejor si es cuadrado o con fondo transparente.</p>
        </div>
      </div>
    </div>
  )
}
