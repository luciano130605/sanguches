import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import type { Shop } from '../lib/types'
import { CYCLE_LABEL, FREE_ORDER_LIMIT, PLAN_ROWS, PRICES, REFERRAL_MONTHS, isForever, type Billing, type BillingCycle } from '../lib/plans'
import { formatPrice } from '../lib/format'
import { inviteLink } from '../lib/referral'
import { Button, Icon } from './ui'

const fmtDate = (iso: string) => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

/** Pestaña "Plan": en qué plan está, cuántos pedidos lleva este mes y pasar a Pro. */
export default function PlanTab({ shop, onError, onPlanChange }: { shop: Shop; onError: (e: unknown) => void; onPlanChange?: () => void }) {
  const nav = useNavigate()
  const [billing, setBilling] = useState<Billing | null>(null)
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [redeeming, setRedeeming] = useState(false)
  const [codeMsg, setCodeMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = () => store.getBilling(shop.id).then(setBilling).catch(onError)
  useEffect(() => { load() }, [shop.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function upgrade() {
    setBusy(true)
    try {
      const { id, checkoutUrl } = await store.startCheckout(shop.id, cycle)
      // Con Mercado Pago se va a su checkout; vuelve solo a /admin/pago/:id.
      if (checkoutUrl) location.href = checkoutUrl
      else nav(`/admin/pago/${id}`)
    } catch (e) {
      onError(e)
      setBusy(false)
    }
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const [copiedInvite, setCopiedInvite] = useState(false)
  async function shareInvite() {
    const url = inviteLink(shop.slug)
    if (canShare) {
      await navigator.share({ title: 'Sanguchería QR', text: `Te paso Sanguchería QR, lo uso en ${shop.name} para tomar pedidos por QR. Si te sumás con mi link y pasás a Pro, los dos ganamos un mes gratis.`, url }).catch(() => {})
      return
    }
    await navigator.clipboard.writeText(url).catch(() => {})
    setCopiedInvite(true)
    setTimeout(() => setCopiedInvite(false), 1500)
  }

  async function redeem(e: React.FormEvent) {
    e.preventDefault()
    setRedeeming(true)
    setCodeMsg(null)
    try {
      const r = await store.redeemCode(shop.id, code)
      setCodeMsg({ ok: true, text: r.forever ? '¡Listo! Tu local quedó Pro para siempre.' : `¡Listo! Sumaste ${r.months} ${r.months === 1 ? 'mes' : 'meses'} de Pro (hasta el ${fmtDate(r.until)}).` })
      setCode('')
      await load()
      onPlanChange?.()
    } catch (err) {
      setCodeMsg({ ok: false, text: (err as Error).message })
    } finally {
      setRedeeming(false)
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
              {isForever(billing.planUntil) ? (
                <strong className="text-paper">Para siempre</strong>
              ) : (
                <>{billing.cycle ? `Plan ${CYCLE_LABEL[billing.cycle]} · ` : ''}vigente hasta el <strong className="text-paper">{fmtDate(billing.planUntil)}</strong></>
              )}
            </p>
          )}
        </div>

        {billing.pro ? (
          <p className="mt-3 text-paper/80">Pedidos ilimitados, pedidos de grupo, notificaciones al celular, opiniones, horario automático, tu color, redes y reseñas, y sin la leyenda de Sanguchería QR.</p>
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

      {/* Código de regalo */}
      {!isForever(billing.planUntil) && (
        <section className="rounded-3xl bg-card p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">¿Tenés un código?</h2>
          <p className="mt-1 text-sm text-muted">Si te regalaron meses de Pro, canjealos acá.</p>
          <form onSubmit={redeem} className="mt-3 flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SQ-XXXX-XXXX"
              aria-label="Código de regalo"
              autoCapitalize="characters"
              className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 font-mono text-base tracking-wider uppercase outline-none focus:border-[var(--accent)]"
            />
            <Button type="submit" disabled={redeeming || code.trim().length < 6}>{redeeming ? 'Canjeando…' : 'Canjear'}</Button>
          </form>
          {codeMsg && (
            <p role="status" className={`mt-2 text-sm font-semibold ${codeMsg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{codeMsg.text}</p>
          )}
        </section>
      )}

      {/* Pasar a Pro / renovar */}
      {!isForever(billing.planUntil) && (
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
          {busy ? (billing.mp ? 'Yendo a Mercado Pago…' : 'Un segundo…')
            : `${billing.pro ? `Extender ${CYCLE_LABEL[cycle]}` : 'Pasar a Pro'} · ${formatPrice(PRICES[cycle])}${billing.mp ? ' con Mercado Pago' : ''}`}
        </Button>
        <p className="mt-2 text-center text-xs text-muted">
          {billing.mp ? 'Pagás en Mercado Pago y volvés acá. Por ahora es en modo prueba: no se cobra nada.' : 'Por ahora los pagos son de prueba: no se cobra nada.'}
        </p>
      </section>
      )}

      {/* Invitar a otro local */}
      <section className="rounded-3xl bg-card p-6 ring-1 ring-line">
        <h2 className="font-display text-xl font-bold">Invitá a otro local</h2>
        <p className="mt-1 text-sm text-muted">
          {isForever(billing.planUntil)
            ? `Pasale tu link a otra sanguchería: cuando se sume y pague Pro, gana ${REFERRAL_MONTHS} mes gratis.`
            : `Pasale tu link a otra sanguchería. Cuando se sume y pague Pro por primera vez, los dos ganan ${REFERRAL_MONTHS} mes de Pro gratis.`}
        </p>
        <div className="mt-3 flex gap-2">
          <input
            readOnly
            value={inviteLink(shop.slug)}
            aria-label="Tu link para invitar"
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm text-muted outline-none"
          />
          <Button onClick={shareInvite}>{copiedInvite ? '¡Copiado!' : canShare ? 'Compartir' : 'Copiar'}</Button>
        </div>
        <p className="mt-2 text-sm text-muted">
          {billing.referrals.joined === 0
            ? 'Todavía no se sumó nadie con tu link.'
            : `${billing.referrals.joined} ${billing.referrals.joined === 1 ? 'local se sumó' : 'locales se sumaron'} con tu link · ${billing.referrals.rewarded} ya ${billing.referrals.rewarded === 1 ? 'pagó' : 'pagaron'}.`}
        </p>
      </section>

      {billing.payments.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-bold">Pagos</h2>
          <ul className="mt-3 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
            {billing.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="block font-semibold">
                    {p.kind === 'referral'
                      ? `Invitación con ${p.referral} · ${p.months ?? REFERRAL_MONTHS} ${(p.months ?? REFERRAL_MONTHS) === 1 ? 'mes' : 'meses'}`
                      : p.kind === 'code'
                      ? `Código ${p.code} · ${p.months === null ? 'para siempre' : `${p.months} ${p.months === 1 ? 'mes' : 'meses'}`}`
                      : `Pro ${CYCLE_LABEL[p.cycle]}${p.kind === 'mp' ? ' · Mercado Pago' : ''}`}
                  </span>
                  <span className="text-muted">{p.paidAt ? fmtDate(p.paidAt) : ''}</span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">{p.kind === 'code' || p.kind === 'referral' ? 'Regalo' : formatPrice(p.amount)}</span>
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
