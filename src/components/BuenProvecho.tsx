import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Order, PublicOrder } from '../lib/types'
import { formatPrice } from '../lib/format'
import { instagramUrl } from '../lib/social'
import { OrderLines } from './OrderLines'
import RateCard from './RateCard'
import { Icon, ShopLogo } from './ui'

/** Cuando el cliente ya recibió su pedido: cierre lindo, calificación y redes. */
export default function BuenProvecho({ order, onRated }: { order: PublicOrder; onRated: (o: Order) => void }) {
  const [showTicket, setShowTicket] = useState(false)
  const { shop } = order

  return (
    <div style={{ ['--accent' as string]: shop.accent }} className="relative min-h-dvh overflow-hidden bg-[var(--accent)] text-white">
      <Confetti />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {shop.logoUrl && (
          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-white p-1.5 shadow-lg">
            <ShopLogo url={shop.logoUrl} name={shop.name} className="size-full" />
          </span>
        )}

        <div className="mt-6 flex justify-center" aria-hidden>
          <Sandwich />
        </div>

        <h1 className="mt-4 text-center font-display text-5xl leading-none font-extrabold tracking-tight animate-rise" style={{ animationDelay: '.55s' }}>¡Buen provecho!</h1>
        <p className="mt-3 text-center text-xl font-semibold animate-rise" style={{ animationDelay: '.65s' }}>{order.customerName}, que lo disfrutes.</p>
        <p className="mt-1 text-center text-sm text-white/75 animate-rise" style={{ animationDelay: '.7s' }}>Pedido #{order.number} · {shop.name}</p>

        {shop.pro && (
          <div className="mt-8 text-ink animate-rise" style={{ animationDelay: '.85s' }}>
            <RateCard order={order} onRated={onRated} />
          </div>
        )}

        {(shop.instagram || shop.googleReviewUrl) && (
          <div className="mt-4 grid gap-2 animate-rise" style={{ animationDelay: '.95s' }}>
            {shop.googleReviewUrl && (
              <a
                href={shop.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 font-semibold text-ink shadow-sm transition active:scale-[.98]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-paper"><Icon name="google" className="size-5" /></span>
                <span className="flex-1 leading-tight">
                  Dejanos una reseña en Google
                  <span className="block text-sm font-normal text-muted">Nos ayuda un montón</span>
                </span>
                <Icon name="ext" className="size-4 text-muted" />
              </a>
            )}
            {shop.instagram && (
              <a
                href={instagramUrl(shop.instagram)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 font-semibold text-ink shadow-sm transition active:scale-[.98]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] text-white">
                  <Icon name="instagram" className="size-5" />
                </span>
                <span className="flex-1 leading-tight">
                  Seguinos en Instagram
                  <span className="block text-sm font-normal text-muted">@{shop.instagram}</span>
                </span>
                <Icon name="ext" className="size-4 text-muted" />
              </a>
            )}
          </div>
        )}

        <div className="mt-4">
          <button
            onClick={() => setShowTicket(!showTicket)}
            aria-expanded={showTicket}
            className="flex w-full items-center justify-center gap-1 py-2 text-sm font-semibold text-white/85"
          >
            {showTicket ? 'Ocultar comprobante' : 'Ver comprobante'} <Icon name={showTicket ? 'up' : 'down'} className="size-4" />
          </button>
          {showTicket && (
            <div className="mt-2 rounded-3xl bg-card p-5 text-ink">
              <OrderLines lines={order.lines} />
              <hr className="my-3 border-t-2 border-dashed border-line" />
              <p className="flex items-center justify-between font-bold">
                Total <span className="font-display text-xl tabular-nums">{formatPrice(order.total)}</span>
              </p>
            </div>
          )}
        </div>

        <Link
          to={`/p/${shop.slug}`}
          className="mt-auto block rounded-2xl bg-white/15 py-4 text-center text-lg font-bold backdrop-blur transition hover:bg-white/25"
        >
          Hacer otro pedido
        </Link>
      </div>
    </div>
  )
}

/** Sánguche que cae y rebota. */
function Sandwich() {
  return (
    <svg viewBox="0 0 32 32" className="size-32 drop-shadow-xl animate-drop-bounce">
      <path d="M6 13c0-4 4.5-6 10-6s10 2 10 6z" fill="#f7d9a8" />
      <circle cx="12" cy="10" r=".6" fill="#c98b4a" /><circle cx="16" cy="9" r=".6" fill="#c98b4a" /><circle cx="20" cy="10.3" r=".6" fill="#c98b4a" />
      <rect x="5" y="14.5" width="22" height="2.5" rx="1.2" fill="#7ac74f" />
      <rect x="5.5" y="18" width="21" height="2.5" rx="1.2" fill="#e8a0a0" />
      <path d="M6 22h20c0 2-1.5 3-4 3H10c-2.5 0-4-1-4-3z" fill="#f7d9a8" />
    </svg>
  )
}

/** Confetti que cae una sola vez. */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        duration: 2.4 + Math.random() * 1.6,
        rotate: Math.random() * 360,
        drift: (Math.random() - 0.5) * 30,
        color: ['#ffffff', '#f7d9a8', '#7ac74f', '#ffd43b', '#1d1a17'][i % 5],
        w: 6 + Math.random() * 6,
      })),
    [],
  )
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute -top-6 block rounded-[2px] animate-confetti"
          style={{
            left: `${p.left}%`,
            width: p.w,
            height: p.w * 1.6,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            ['--r' as string]: `${p.rotate}deg`,
            ['--dx' as string]: `${p.drift}vw`,
          }}
        />
      ))}
    </div>
  )
}
