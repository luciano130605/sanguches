import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { store } from '../lib/store'
import type { Board } from '../lib/types'
import type { Promo } from '../lib/pricing'
import { formatPrice } from '../lib/format'
import { useNow, usePolling, useTitle } from '../lib/hooks'
import { pollMs, useLive } from '../lib/live'
import { chime, unlockSound } from '../lib/notify'
import { Icon, ShopLogo } from '../components/ui'

type Called = { number: number; customerName: string }

const SPOT_MS = 5000 // cuánto dura el cartel grande de "¡Listo!"
const PROMO_MS = 8000 // cada cuánto cambia el combo del carrusel

/** Para una tele en el local: quién está en preparación y quién tiene que retirar. */
export default function Llamador() {
  const { slug = '' } = useParams()
  const [board, setBoard] = useState<Board | null | undefined>(undefined)
  const seen = useRef<Set<number> | null>(null)
  const [queue, setQueue] = useState<Called[]>([]) // los que acaban de pasar a listo
  const [soundOn, setSoundOn] = useState(false)
  const [qr, setQr] = useState<string | null>(null)
  const idle = useIdleCursor()

  const load = async () => setBoard(await store.getBoard(slug))
  const live = useLive(slug ? { slug } : null, () => { load().catch(() => {}) })
  usePolling(load, pollMs(live), [slug])
  useTitle(board ? `Llamador · ${board.shop.name}` : 'Llamador')

  // QR para pedir, que se muestra cuando no hay pedidos.
  useEffect(() => {
    QRCode.toDataURL(`${location.origin}/p/${slug}`, { margin: 1, width: 720, errorCorrectionLevel: 'M', color: { dark: '#141210', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(null))
  }, [slug])

  // Detectamos los que pasaron a "listo" desde la última vez.
  useEffect(() => {
    if (!board) return
    const now = new Set(board.ready.map((r) => r.number))
    if (seen.current) {
      const nuevos = board.ready.filter((r) => !seen.current!.has(r.number)).reverse()
      if (nuevos.length) setQueue((q) => [...q, ...nuevos])
    }
    seen.current = now
  }, [board])

  // Cartel grande: uno por vez, con sonido.
  const spot = queue[0] ?? null
  useEffect(() => {
    if (!spot) return
    chime()
    const t = setTimeout(() => setQueue((q) => q.slice(1)), SPOT_MS)
    return () => clearTimeout(t)
  }, [spot])

  function activate() {
    unlockSound()
    setSoundOn(true)
    chime()
    document.documentElement.requestFullscreen?.().catch(() => {})
  }

  if (board === undefined) return <div className="min-h-dvh bg-kitchen" />
  if (board === null) return <div className="grid min-h-dvh place-items-center bg-kitchen text-white/60">No existe el local</div>

  const empty = board.preparing.length === 0 && board.ready.length === 0

  return (
    <div
      style={{ ['--accent' as string]: board.shop.accent }}
      className={`relative flex h-dvh flex-col overflow-hidden bg-kitchen text-white select-none ${idle ? 'cursor-none' : ''}`}
      onPointerDown={() => unlockSound()}
    >
      <Header name={board.shop.name} logo={board.shop.logoUrl} />

      {empty ? (
        <PromoCarousel promos={board.promos ?? []} qr={qr} />
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_2fr] gap-[2.5vw] px-[3.5vw] pt-[2vh] pb-[4vh]">
          <section className="min-h-0">
            <h2 className="flex items-center gap-[0.8vw] text-[1.7vw] font-semibold uppercase tracking-[.2em] text-white/50">
              <Icon name="chef" className="size-[2vw]" /> Preparando
            </h2>
            <ul className="mt-[2.5vh] grid grid-cols-3 gap-x-[1.5vw] gap-y-[2vh]">
              {board.preparing.slice(0, 15).map((o) => (
                <li key={o.number} className="font-display text-[5vw] leading-none font-bold tabular-nums text-white/75">{o.number}</li>
              ))}
            </ul>
            {board.preparing.length > 15 && <p className="mt-[2vh] text-[1.6vw] text-white/40">y {board.preparing.length - 15} más</p>}
          </section>

          <section className="flex min-h-0 flex-col rounded-[2vw] bg-[var(--accent)] p-[2.5vw] shadow-2xl">
            <h2 className="flex items-center gap-[1vw] text-[2vw] font-bold uppercase tracking-[.18em]">
              <Icon name="bell" className="size-[2.4vw]" /> Retirá tu pedido
            </h2>
            {board.ready.length === 0 ? (
              <p className="grid flex-1 place-items-center text-center text-[2.4vw] font-semibold text-white/70">Ya casi… en un toque salen los primeros.</p>
            ) : (
              <ul className="mt-[3vh] grid grid-cols-2 content-start gap-x-[3vw] gap-y-[3.5vh]">
                {board.ready.slice(0, 6).map((o, i, list) => (
                  <li key={o.number} className={`flex min-w-0 items-baseline gap-[1.4vw] ${i === 0 ? 'animate-pop' : ''}`}>
                    {/* Con pocos pedidos listos, los números se ven todavía más grandes. */}
                    <span className={`font-display leading-[.85] font-extrabold tabular-nums ${list.length <= 2 ? 'text-[12vw]' : list.length <= 4 ? 'text-[10vw]' : 'text-[8.5vw]'}`}>{o.number}</span>
                    <span className={`min-w-0 truncate font-semibold ${list.length <= 2 ? 'text-[3.4vw]' : 'text-[2.8vw]'}`}>{o.customerName}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {spot && <Spotlight key={`${spot.number}-${queue.length}`} called={spot} />}

      {!soundOn && (
        <button
          onClick={activate}
          className="absolute right-[2vw] bottom-[2vh] z-30 flex items-center gap-2 rounded-full bg-white/10 px-5 py-3 text-base font-semibold text-white/80 backdrop-blur hover:bg-white/20"
        >
          <Icon name="bell" className="size-5" /> Activar sonido y pantalla completa
        </button>
      )}
    </div>
  )
}

function Header({ name, logo }: { name: string; logo?: string | null }) {
  const now = useNow(15_000)
  const time = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' }).format(now)
  return (
    <header className="flex items-center justify-between gap-[2vw] px-[3.5vw] pt-[3vh]">
      <div className="flex min-w-0 items-center gap-[1.2vw]">
        {logo ? (
          // Placa clara detrás: un logo oscuro también se ve sobre el fondo negro.
          <span className="grid size-[4.8vw] shrink-0 place-items-center rounded-[1.2vw] bg-white p-[0.4vw]">
            <ShopLogo url={logo} name={name} className="size-full" />
          </span>
        ) : (
          <ShopLogo name={name} className="size-[4.5vw] rounded-[1.2vw]" initialClass="text-[2.6vw]" />
        )}
        <p className="truncate font-display text-[3vw] font-extrabold tracking-tight">{name}</p>
      </div>
      <div className="flex shrink-0 items-center gap-[2vw] text-white/50">
        <p className="text-[1.4vw]">Mirá tu número en el comprobante</p>
        <p className="font-display text-[2.6vw] font-bold tabular-nums text-white/80">{time}</p>
      </div>
    </header>
  )
}

/** Cartel a pantalla completa cuando un pedido pasa a "listo". */
function Spotlight({ called }: { called: Called }) {
  return (
    <div className="absolute inset-0 z-20 grid place-items-center overflow-hidden bg-[var(--accent)] animate-spot-in" role="status" aria-live="assertive">
      <span className="absolute size-[40vw] rounded-full border-[0.6vw] border-white/40 animate-ring" />
      <span className="absolute size-[40vw] rounded-full border-[0.6vw] border-white/30 animate-ring [animation-delay:.6s]" />
      <div className="relative text-center">
        <p className="text-[3.4vw] font-bold uppercase tracking-[.3em] text-white/90">¡Listo!</p>
        <p className="font-display text-[26vw] leading-[.85] font-extrabold tabular-nums animate-pop">{called.number}</p>
        <p className="mt-[2vh] text-[5vw] font-bold">{called.customerName}</p>
        <p className="mt-[1vh] text-[2vw] text-white/80">Acercate al mostrador a retirarlo</p>
      </div>
    </div>
  )
}

/** Sin pedidos: los combos van pasando, con el QR para pedir. */
function PromoCarousel({ promos, qr }: { promos: Promo[]; qr: string | null }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (promos.length < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % promos.length), PROMO_MS)
    return () => clearInterval(t)
  }, [promos.length])
  const p = promos[i % Math.max(1, promos.length)]

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[3fr_2fr] items-center gap-[4vw] px-[5vw] pb-[5vh]">
      {p ? (
        <div key={i} className="animate-slide-in">
          <p className="inline-flex items-center gap-[0.8vw] rounded-full bg-[var(--accent)] px-[1.6vw] py-[0.8vh] text-[1.6vw] font-bold uppercase tracking-[.15em]">
            <Icon name="combo" className="size-[1.8vw]" /> {p.regular ? 'Combo' : 'De la casa'}
          </p>
          <h2 className="mt-[3vh] font-display text-[6.5vw] leading-[.95] font-extrabold tracking-tight">{p.name}</h2>
          {p.description && <p className="mt-[2vh] max-w-[40vw] text-[2vw] text-white/70">{p.description}</p>}
          <ul className="mt-[3vh] flex flex-wrap gap-[0.8vw]">
            {p.items.map((it, k) => (
              <li key={k} className="rounded-full bg-white/10 px-[1.4vw] py-[0.8vh] text-[1.7vw] font-semibold">{it}</li>
            ))}
          </ul>
          <p className="mt-[4vh] flex items-baseline gap-[1.5vw]">
            <span className="font-display text-[7vw] leading-none font-extrabold tabular-nums">{formatPrice(p.price)}</span>
            {p.regular && <span className="text-[2.6vw] font-semibold text-white/40 tabular-nums line-through">{formatPrice(p.regular)}</span>}
          </p>
          {promos.length > 1 && (
            <div className="mt-[4vh] flex gap-[0.6vw]" aria-hidden>
              {promos.map((_, k) => (
                <span key={k} className={`h-[0.7vh] rounded-full transition-all ${k === i % promos.length ? 'w-[3vw] bg-white' : 'w-[1vw] bg-white/25'}`} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div>
          <h2 className="font-display text-[6vw] leading-[.95] font-extrabold tracking-tight">Armá tu sánguche como quieras</h2>
          <p className="mt-[3vh] text-[2.4vw] text-white/70">Elegís pan, fiambre y todo lo demás desde el celular.</p>
        </div>
      )}

      <div className="flex flex-col items-center">
        {qr && <img src={qr} alt="QR para pedir" className="w-[24vw] rounded-[1.5vw] bg-white p-[1vw] shadow-2xl" />}
        <p className="mt-[3vh] text-center font-display text-[2.6vw] font-bold">Escaneá y pedí</p>
        <p className="text-center text-[1.6vw] text-white/60">Pagás en caja y te avisamos acá</p>
      </div>
    </div>
  )
}

/** Esconde el puntero del mouse si no se mueve (para que no quede en la tele). */
function useIdleCursor() {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 3000) }
    wake()
    window.addEventListener('pointermove', wake)
    return () => { clearTimeout(t); window.removeEventListener('pointermove', wake) }
  }, [])
  return idle
}
