import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { store } from '../lib/store'
import type { Board } from '../lib/types'
import { usePolling, useTitle } from '../lib/hooks'
import { pollMs, useLive } from '../lib/live'

/** Para una tele en el local: quién está en preparación y quién tiene que retirar. */
export default function Llamador() {
  const { slug = '' } = useParams()
  const [board, setBoard] = useState<Board | null | undefined>(undefined)
  const [fresh, setFresh] = useState<Set<number>>(new Set())
  const seen = useRef<Set<number> | null>(null)

  const load = async () => setBoard(await store.getBoard(slug))
  const live = useLive(slug ? { slug } : null, () => { load().catch(() => {}) })
  usePolling(load, pollMs(live), [slug])
  useTitle(board ? `Llamador · ${board.shop.name}` : 'Llamador')

  // Los que acaban de pasar a "listo" se destacan unos segundos.
  useEffect(() => {
    if (!board) return
    const now = new Set(board.ready.map((r) => r.number))
    if (seen.current) {
      const nuevos = [...now].filter((n) => !seen.current!.has(n))
      if (nuevos.length) {
        setFresh(new Set(nuevos))
        setTimeout(() => setFresh(new Set()), 8000)
      }
    }
    seen.current = now
  }, [board])

  if (board === undefined) return <div className="min-h-dvh bg-kitchen" />
  if (board === null) return <div className="grid min-h-dvh place-items-center bg-kitchen text-white/60">No existe el local</div>

  return (
    <div style={{ ['--accent' as string]: board.shop.accent }} className="flex min-h-dvh flex-col bg-kitchen text-white">
      <header className="flex items-baseline justify-between px-[4vw] pt-[3vh]">
        <p className="font-display text-[3vw] font-extrabold">{board.shop.name}</p>
        <p className="text-[1.4vw] text-white/50">Mirá tu número en el comprobante</p>
      </header>

      <div className="grid flex-1 grid-cols-[1fr_2fr] gap-[3vw] px-[4vw] py-[4vh]">
        <section>
          <h2 className="text-[1.6vw] font-semibold uppercase tracking-widest text-white/50">Preparando</h2>
          <ul className="mt-[2vh] flex flex-wrap gap-[1vw]">
            {board.preparing.map((o) => (
              <li key={o.number} className="font-display text-[4vw] leading-none font-bold tabular-nums text-white/70">
                {o.number}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-[2vw] bg-[var(--accent)] p-[2.5vw]">
          <h2 className="text-[1.8vw] font-bold uppercase tracking-widest">Retirá tu pedido</h2>
          <ul className="mt-[2vh] grid grid-cols-2 gap-x-[2vw] gap-y-[2vh]">
            {board.ready.slice(0, 8).map((o) => (
              <li key={o.number} className={`flex items-baseline gap-[1.2vw] ${fresh.has(o.number) ? 'animate-pop' : ''}`}>
                <span className="font-display text-[6vw] leading-none font-extrabold tabular-nums">{o.number}</span>
                <span className="truncate text-[2.4vw] font-semibold">{o.customerName}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
