import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { Shop } from '../lib/types'
import { Button, Icon } from './ui'

const isLocal = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host)

export default function QrTab({ shop }: { shop: Shop }) {
  // Dirección que va en el QR: la actual, la IP de la compu en la red, o una
  // que escribas vos (ej. un túnel https://xxxx.devtunnels.ms). Se recuerda.
  const BASE_KEY = 'sanguche:qr-base'
  const [lanOptions, setLanOptions] = useState<string[]>([])
  const [base, setBase] = useState(() => localStorage.getItem(BASE_KEY) || location.origin)
  const [custom, setCustom] = useState('')
  const [png, setPng] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    fetch('/__demo/net')
      .then((r) => (r.ok ? r.json() : { urls: [] }))
      .then(({ urls }: { urls: string[] }) => setLanOptions(urls.map((u) => u.replace(/\/$/, ''))))
      .catch(() => {})
  }, [])

  function choose(value: string) {
    const clean = value.trim().replace(/\/+$/, '')
    try { new URL(clean) } catch { return }
    setBase(clean)
    localStorage.setItem(BASE_KEY, clean)
  }

  const options = [...new Set([location.origin, ...lanOptions, base])]

  const url = `${base}/p/${shop.slug}`
  const unreachable = (() => { try { return isLocal(new URL(base).hostname) } catch { return false } })()

  useEffect(() => {
    QRCode.toDataURL(url, {
      width: 1200,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#1d1a17', light: '#ffffff' },
    }).then(setPng)
  }, [url])

  async function copy() {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="grid items-start gap-8 sm:grid-cols-[minmax(0,320px)_1fr]">
      {/* Tarjeta para imprimir y poner en el mostrador */}
      <div className="print-area mx-auto w-full max-w-[320px] rounded-3xl bg-white p-7 text-center shadow-sm ring-1 ring-line">
        <p className="font-display text-2xl font-extrabold leading-tight">{shop.name}</p>
        <div className="mx-auto mt-1.5 h-1 w-10 rounded-full bg-[var(--accent)]" />
        {png ? (
          <img src={png} alt={`Código QR de ${url}`} className="mx-auto mt-5 w-full" />
        ) : (
          <div className="mt-5 aspect-square w-full animate-pulse rounded-xl bg-line/50" />
        )}
        <p className="mt-4 flex items-center justify-center gap-1.5 text-sm font-bold"><Icon name="sandwich" /> Escaneá y armá tu sánguche</p>
        <p className="mt-0.5 text-xs text-muted">Pedís desde el celular y pagás en caja</p>
      </div>

      <div className="space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold">Tu QR</h2>
          <p className="mt-1 text-muted">
            Imprimilo y ponelo en el mostrador. Si cambiás precios o ingredientes, el QR sigue siendo el mismo.
          </p>
        </div>

        <div className="rounded-xl bg-card p-4 ring-1 ring-line">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Icon name="qr" /> Dirección del QR</p>
          <div className="mt-2 flex flex-col gap-1.5">
            {options.map((o) => (
              <label key={o} className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="qr-base" checked={base === o} onChange={() => choose(o)} className="accent-[var(--accent)]" />
                <span className="truncate font-medium">{o}</span>
                <span className="shrink-0 text-xs text-muted">
                  {o === location.origin ? 'esta pestaña' : lanOptions.includes(o) ? 'misma WiFi' : 'personalizada'}
                </span>
              </label>
            ))}
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); choose(custom); setCustom('') }}
            className="mt-3 flex gap-2"
          >
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Otra: https://xxxx-5173.brs.devtunnels.ms"
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
            <Button type="submit" variant="secondary" className="py-2" disabled={!custom.trim()}>Usar</Button>
          </form>
        </div>
        {unreachable && (
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-200">
            <p className="flex items-center gap-1.5 font-semibold"><Icon name="alert" /> El celular no puede abrir “localhost”</p>
            <p className="mt-0.5">Elegí la dirección de la WiFi o tu túnel para probar desde el celular. Localhost solo sirve en esta compu.</p>
          </div>
        )}

        <div className="rounded-xl bg-card px-3 py-2.5 ring-1 ring-line">
          <p className="text-xs text-muted">Link</p>
          <p className="truncate font-medium">{url}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {png && (
            <a
              href={png}
              download={`qr-${shop.slug}.png`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper hover:bg-ink/85"
            >
              <Icon name="download" /> Descargar PNG
            </a>
          )}
          <Button variant="secondary" onClick={() => window.print()}><Icon name="print" /> Imprimir</Button>
          <Button variant="secondary" onClick={copy}><Icon name={copied ? 'check' : 'copy'} /> {copied ? '¡Copiado!' : 'Copiar link'}</Button>
        </div>

        <div className="rounded-xl bg-card px-4 py-3 text-sm ring-1 ring-line">
          <p className="flex items-center gap-1.5 font-semibold"><Icon name="tv" /> Llamador para la tele</p>
          <p className="mt-0.5 text-muted">Abrí este link en un Smart TV o una compu conectada a la tele, en pantalla completa:</p>
          <a href={`${base}/llamador/${shop.slug}`} target="_blank" rel="noreferrer" className="mt-1 block truncate font-medium text-[var(--accent)] underline underline-offset-2">
            {base}/llamador/{shop.slug}
          </a>
        </div>
      </div>
    </div>
  )
}
