import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { Icon, type IconName } from '../components/ui'
import { FREE_ORDER_LIMIT, PLAN_ROWS, PRICES, type BillingCycle } from '../lib/plans'
import { formatPrice } from '../lib/format'

/** Página de inicio del producto: qué es, cómo funciona y capturas reales. */
export default function Landing() {
  useTitle('Sanguchería QR · Pedidos por QR para tu sanguchería')
  const [logged, setLogged] = useState(false)
  useEffect(() => { store.getSession().then((s) => setLogged(!!s)).catch(() => {}) }, [])

  return (
    <div style={{ ['--accent' as string]: '#d9480f' }} className="bg-paper text-ink">
      <Nav logged={logged} />
      <Hero logged={logged} />
      <Steps />
      <Screens />
      <Features />
      <Pricing logged={logged} />
      <Faq />
      <FinalCta logged={logged} />
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-sm text-muted">
          <span className="flex items-center gap-2 font-semibold text-ink"><img src="/favicon.svg" alt="" className="size-6" /> Sanguchería QR</span>
          <span>
            Hecho en Buenos Aires por{' '}
            <a href="https://lucianodelapena.com" className="font-semibold text-ink underline underline-offset-4">Luciano de la Peña</a>
          </span>
        </div>
      </footer>
    </div>
  )
}

// ---------------------------------------------------------------------------

function Nav({ logged }: { logged: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <a href="#" className="flex items-center gap-2 font-display text-base font-extrabold tracking-tight whitespace-nowrap sm:text-lg">
          <img src="/favicon.svg" alt="" className="size-8" /> Sanguchería QR
        </a>
        <nav className="hidden items-center gap-7 text-sm font-semibold text-muted md:flex" aria-label="Secciones">
          <a href="#como-funciona" className="hover:text-ink">Cómo funciona</a>
          <a href="#pantallas" className="hover:text-ink">Pantallas</a>
          <a href="#planes" className="hover:text-ink">Planes</a>
          <a href="#preguntas" className="hover:text-ink">Preguntas</a>
        </nav>
        <div className="flex items-center gap-2">
          {logged ? (
            <Link to="/admin" className="rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-paper">Ir a mi panel</Link>
          ) : (
            <>
              <Link to="/login" className="rounded-xl px-3 py-2.5 text-sm font-semibold whitespace-nowrap hover:bg-ink/5">Ingresar</Link>
              <Link to="/login?crear=1" className="rounded-xl bg-[var(--accent)] px-3.5 py-2.5 text-sm font-bold whitespace-nowrap text-white sm:px-4">Crear <span className="hidden sm:inline">mi local</span></Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function Hero({ logged }: { logged: boolean }) {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-14 pb-20 lg:grid-cols-[1.05fr_.95fr] lg:pt-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)]/10 px-3 py-1.5 text-sm font-bold text-[var(--accent)]">
            <Icon name="qr" className="size-4" /> Pedidos por QR para sangucherías
          </p>
          <h1 className="mt-5 font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-[.98] font-extrabold tracking-tight">
            Que el cliente arme su sánguche.{' '}
            <span className="text-[var(--accent)]">Vos cobrá y prepará.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted">
            Escanea el QR, elige pan, fiambre y todo lo demás desde su celular, paga en caja y le avisamos cuando está listo.
            Sin apps, sin anotar pedidos a mano y sin errores.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={logged ? '/admin' : '/login?crear=1'}
              className="inline-flex items-center gap-2 rounded-2xl bg-[var(--accent)] px-6 py-4 text-lg font-bold text-white shadow-lg shadow-[var(--accent)]/25 transition hover:brightness-105 active:scale-[.98]"
            >
              {logged ? 'Ir a mi panel' : 'Crear mi local'} <Icon name="next" className="size-5" />
            </Link>
            <a href="#como-funciona" className="inline-flex items-center gap-2 rounded-2xl px-6 py-4 text-lg font-bold ring-1 ring-line hover:bg-card">
              Ver cómo funciona
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
            {['El cliente no descarga nada', 'Arranca con un menú de ejemplo', 'Anda en cualquier celular'].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <span className="grid size-5 place-items-center rounded-full bg-emerald-600 text-white"><Icon name="check" className="size-3" strokeWidth={3} /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto h-[540px] w-full max-w-[460px] sm:h-[600px]">
          <div aria-hidden className="absolute inset-x-6 top-10 bottom-6 rounded-[3rem] bg-[var(--accent)]/12" />
          <Phone src="/landing/phone-builder.webp" alt="El cliente arma su sánguche paso a paso" className="absolute top-0 left-0 w-[58%] -rotate-[5deg]" />
          <Phone src="/landing/phone-ready.webp" alt="Aviso de pedido listo en el celular" className="absolute right-0 bottom-0 w-[58%] rotate-[4deg]" />
          <span className="absolute top-[47%] -left-1 z-10 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-sm font-bold shadow-xl ring-1 ring-line sm:-left-6">
            <span className="grid size-7 place-items-center rounded-full bg-[var(--accent)] text-white"><Icon name="bell" className="size-4" /></span>
            ¡Tu pedido #12 está listo!
          </span>
        </div>
      </div>
    </section>
  )
}

function Phone({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  return (
    <figure className={`overflow-hidden rounded-[2.3rem] border-[9px] border-ink bg-ink shadow-2xl ${className}`}>
      <img src={src} alt={alt} className="block w-full rounded-[1.6rem]" loading="lazy" />
    </figure>
  )
}

// ---------------------------------------------------------------------------

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'qr', title: 'Escanea el QR', text: 'Desde la mesa, la barra o el mostrador. Se abre el menú en el navegador, sin instalar nada.' },
  { icon: 'sandwich', title: 'Arma su sánguche', text: 'Paso a paso: pan, fiambre, queso, salsas. O elige uno de la casa o un combo y lo modifica.' },
  { icon: 'cash', title: 'Paga en caja', text: 'Dice su número y paga como siempre. Recién ahí el pedido pasa a la cocina.' },
  { icon: 'bell', title: 'Le avisamos', text: 'Cuando está listo le llega una notificación y sale en la tele del local con su nombre.' },
]

function Steps() {
  return (
    <section id="como-funciona" className="scroll-mt-20 border-y border-line bg-card">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <SectionTitle eyebrow="Cómo funciona" title="Del QR al sánguche, en cuatro pasos" />
        <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-3xl bg-paper p-6 ring-1 ring-line">
              <span className="absolute top-5 right-5 font-display text-5xl leading-none font-extrabold text-ink/[.06]">{i + 1}</span>
              <span className="grid size-12 place-items-center rounded-2xl bg-[var(--accent)] text-white"><Icon name={s.icon} className="size-6" /></span>
              <h3 className="mt-5 font-display text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------

function Screens() {
  return (
    <section id="pantallas" className="scroll-mt-20">
      <div className="mx-auto max-w-6xl space-y-28 px-5 py-24">
        <SectionTitle eyebrow="Pantallas" title="Una pantalla para cada uno" subtitle="Todo se actualiza al instante: lo que pasa en la caja lo ve la cocina, y lo que sale de la cocina lo ve el cliente." />

        <ScreenRow
          icon="cashier"
          title="Caja: cobrás con un toque"
          points={['Cada pedido llega con número, nombre y el total ya calculado.', 'Tocás “Cobrado” y pasa a la cocina.', 'Buscador por número o nombre, y lo cobrado en el día.']}
          media={<Shot src="/landing/caja.webp" alt="Pantalla de la caja" />}
        />
        <ScreenRow
          reverse
          icon="chef"
          title="Cocina: todo claro, en tiempo real"
          points={['Los pedidos aparecen al instante, el más viejo primero.', 'Modo tablet: botones gigantes y deslizás para marcar listo.', '“Para preparar”: suma los ingredientes de todos los pedidos.']}
          media={<Shot src="/landing/cocina.webp" alt="Pantalla de la cocina en una tablet" dark />}
        />
        <ScreenRow
          icon="tv"
          title="Llamador para la tele"
          points={['Números enormes de lo que se está preparando y lo que hay que retirar.', 'Cuando un pedido sale, aparece a pantalla completa con sonido.', 'Sin pedidos, pasa tus combos con el QR para pedir.', 'Anda con la tele acostada o parada, y desde el panel elegís sonido, carrusel y reloj.']}
          media={
            <div className="grid grid-cols-[3fr_1fr] items-end gap-4">
              <Shot src="/landing/llamador.webp" alt="Llamador en una tele acostada" dark />
              <figure className="overflow-hidden rounded-2xl shadow-2xl ring-1 ring-ink/80">
                <img src="/landing/llamador-vertical.webp" alt="Llamador en una tele parada" className="block w-full" loading="lazy" />
              </figure>
            </div>
          }
        />
        <ScreenRow
          reverse
          icon="group"
          title="Pedidos de grupo"
          points={['Uno arma el grupo y pasa el link por WhatsApp.', 'Cada uno suma lo suyo desde su celular y ven en vivo quién pide qué.', 'Sale un solo pedido, se paga todo junto y en la cocina cada sánguche dice para quién es.']}
          media={
            <div className="mx-auto grid max-w-lg grid-cols-2 gap-4">
              <Phone src="/landing/phone-grupo.webp" alt="Página del pedido de grupo" className="!rounded-[1.8rem] !border-[7px]" />
              <Phone src="/landing/phone-grupo-ticket.webp" alt="Comprobante del grupo con el nombre de cada uno" className="!rounded-[1.8rem] !border-[7px]" />
            </div>
          }
        />
        <ScreenRow
          icon="phone"
          title="Y el cliente, siempre al tanto"
          points={['Ve cuánto falta para que esté listo.', 'Le llega una notificación cuando lo puede retirar.', 'Al final califica y puede dejarte una reseña en Google o seguirte en Instagram.', 'Letra grande y más contraste con un toque, para quien lo necesite.']}
          media={
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <Phone src="/landing/phone-receipt.webp" alt="Comprobante con tiempo estimado" className="!rounded-[1.6rem] !border-[6px]" />
              <Phone src="/landing/phone-ready.webp" alt="Pedido listo" className="!rounded-[1.6rem] !border-[6px]" />
              <Phone src="/landing/phone-provecho.webp" alt="Pantalla de buen provecho" className="!rounded-[1.6rem] !border-[6px]" />
            </div>
          }
        />
      </div>
    </section>
  )
}

function ScreenRow({ icon, title, points, media, reverse = false }: {
  icon: IconName; title: string; points: string[]; media: ReactNode; reverse?: boolean
}) {
  return (
    <div className={`grid items-center gap-10 lg:grid-cols-[.8fr_1.2fr] ${reverse ? 'lg:[&>*:first-child]:order-2 lg:grid-cols-[1.2fr_.8fr]' : ''}`}>
      <div>
        <span className="grid size-12 place-items-center rounded-2xl bg-ink text-paper"><Icon name={icon} className="size-6" /></span>
        <h3 className="mt-5 font-display text-3xl leading-tight font-extrabold tracking-tight">{title}</h3>
        <ul className="mt-5 space-y-3">
          {points.map((p) => (
            <li key={p} className="flex gap-3 text-lg text-muted">
              <span className="mt-1.5 grid size-5 shrink-0 place-items-center rounded-full bg-[var(--accent)]/12 text-[var(--accent)]"><Icon name="check" className="size-3" strokeWidth={3} /></span>
              {p}
            </li>
          ))}
        </ul>
      </div>
      <div>{media}</div>
    </div>
  )
}

function Shot({ src, alt, dark = false }: { src: string; alt: string; dark?: boolean }) {
  return (
    <figure className={`overflow-hidden rounded-2xl shadow-2xl ring-1 ${dark ? 'ring-ink/80' : 'ring-line'}`}>
      <div className={`flex gap-1.5 px-4 py-3 ${dark ? 'bg-[#2a2622]' : 'bg-line/60'}`} aria-hidden>
        <span className="size-2.5 rounded-full bg-[#ff5f57]" /><span className="size-2.5 rounded-full bg-[#febc2e]" /><span className="size-2.5 rounded-full bg-[#28c840]" />
      </div>
      <img src={src} alt={alt} className="block w-full" loading="lazy" />
    </figure>
  )
}

// ---------------------------------------------------------------------------

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'edit', title: 'Tu menú, a tu manera', text: 'Panes, fiambres, salsas y precios. Marcás algo como agotado y desaparece al toque.' },
  { icon: 'combo', title: 'Combos y de la casa', text: 'Sánguches armados que el cliente puede modificar, y combos con precio cerrado.' },
  { icon: 'clock', title: 'Horarios automáticos', text: 'Abre y cierra solo según el horario de cada día. Fuera de hora, el cliente ve cuándo abrís.' },
  { icon: 'print', title: 'QR listo para imprimir', text: 'Cartel para el mostrador, tarjetas para las mesas o stickers. Con tu logo y tus colores.' },
  { icon: 'timer', title: 'Tiempo estimado', text: 'Se calcula con la cola de la cocina y los tiempos reales del día.' },
  { icon: 'undo', title: 'Repetir el último pedido', text: 'El que vuelve pide lo mismo de siempre con un toque.' },
  { icon: 'star', title: 'Calificaciones', text: 'Cada cliente puntúa su pedido y vos ves las opiniones en el panel.' },
  { icon: 'alert', title: 'Precios siempre bien', text: 'El total lo calcula el servidor. Nadie puede cambiar un precio desde el celular.' },
  { icon: 'refresh', title: 'Cambios al instante', text: 'Cambiás un precio o agotás algo y el menú que tiene abierto el cliente se actualiza solo.' },
  { icon: 'group', title: 'Pedidos de grupo', text: 'Varios piden desde su celular y sale un solo pedido, con el nombre de cada uno.' },
  { icon: 'bell', title: 'Sonido a tu gusto', text: 'Silenciás las pantallas del local o el aviso del cliente, y elegís si el celular vibra.' },
  { icon: 'eye', title: 'Letra grande', text: 'Un toque y el menú se lee mejor: letra más grande y más contraste.' },
]

function Features() {
  return (
    <section className="border-y border-line bg-card">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <SectionTitle eyebrow="Todo incluido" title="Pensado para el día a día del local" />
        <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title}>
              <span className="grid size-11 place-items-center rounded-xl bg-[var(--accent)]/12 text-[var(--accent)]"><Icon name={f.icon} className="size-5" /></span>
              <h3 className="mt-4 font-display text-lg font-bold">{f.title}</h3>
              <p className="mt-1.5 text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Pricing({ logged }: { logged: boolean }) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const to = logged ? '/admin?tab=plan' : '/login?crear=1'
  const cell = (v: string | boolean) =>
    typeof v === 'string' ? <span className="font-semibold">{v}</span>
      : v ? <Icon name="check" className="size-4 text-emerald-600" strokeWidth={2.6} />
      : <span className="text-muted">—</span>
  return (
    <section id="planes" className="scroll-mt-20">
      <div className="mx-auto max-w-5xl px-5 py-24">
        <SectionTitle eyebrow="Planes" title="Empezá gratis, pasate a Pro cuando quieras" subtitle="Sin tarjeta para empezar. El plan se maneja desde tu panel." />
        <div className="mt-8 flex justify-center">
          <div className="flex rounded-xl bg-card p-1 ring-1 ring-line" role="group" aria-label="Forma de pago">
            {(['monthly', 'yearly'] as const).map((c) => (
              <button key={c} type="button" aria-pressed={cycle === c} onClick={() => setCycle(c)} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted aria-pressed:bg-ink aria-pressed:text-paper">
                {c === 'monthly' ? 'Mensual' : 'Anual · 2 meses gratis'}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <div className="flex flex-col rounded-3xl bg-card p-7 ring-1 ring-line">
            <h3 className="font-display text-2xl font-bold">Gratis</h3>
            <p className="mt-1 text-muted">Para arrancar y probarlo en tu local.</p>
            <p className="mt-5 font-display text-5xl font-extrabold">$ 0</p>
            <ul className="mt-6 flex-1 space-y-3">
              {PLAN_ROWS.map((r) => (
                <li key={r.label} className={`flex items-center gap-3 ${r.free ? '' : 'text-muted line-through decoration-line'}`}>
                  <span className="grid w-5 place-items-center">{cell(r.free === true || r.free === false ? r.free : true)}</span>
                  {typeof r.free === 'string' ? `${r.label}: ${r.free.toLowerCase()}` : r.label}
                </li>
              ))}
            </ul>
            <Link to={to} className="mt-7 rounded-2xl py-3.5 text-center font-bold ring-1 ring-line hover:bg-paper">
              {logged ? 'Ir a mi panel' : 'Empezar gratis'}
            </Link>
          </div>
          <div className="relative flex flex-col rounded-3xl bg-ink p-7 text-paper">
            <span className="absolute top-6 right-6 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">Recomendado</span>
            <h3 className="font-display text-2xl font-bold">Pro</h3>
            <p className="mt-1 text-paper/70">Para locales con movimiento todos los días.</p>
            <p className="mt-5 flex items-baseline gap-2">
              <span className="font-display text-5xl font-extrabold tabular-nums">{formatPrice(PRICES[cycle])}</span>
              <span className="text-paper/60">/ {cycle === 'monthly' ? 'mes' : 'año'}</span>
            </p>
            {cycle === 'yearly' && <p className="text-sm text-emerald-300">Equivale a {formatPrice(Math.round(PRICES.yearly / 12))} por mes.</p>}
            <ul className="mt-6 flex-1 space-y-3">
              {PLAN_ROWS.map((r) => (
                <li key={r.label} className="flex items-center gap-3">
                  <span className="grid w-5 place-items-center"><Icon name="check" className="size-4 text-emerald-400" strokeWidth={2.6} /></span>
                  {typeof r.pro === 'string' ? `Pedidos ${r.pro.toLowerCase()}` : r.label}
                </li>
              ))}
            </ul>
            <Link to={to} className="mt-7 rounded-2xl bg-[var(--accent)] py-3.5 text-center font-bold text-white">
              {logged ? 'Pasar a Pro desde mi panel' : 'Empezar gratis y pasar a Pro'}
            </Link>
          </div>
        </div>
        <p className="mt-6 text-center text-sm text-muted">Precios en pesos argentinos. El plan gratis llega hasta {FREE_ORDER_LIMIT} pedidos por mes.</p>
      </div>
    </section>
  )
}

const FAQ: { q: string; a: string }[] = [
  { q: '¿Cuánto cuesta?', a: `Hay un plan gratis de hasta ${FREE_ORDER_LIMIT} pedidos por mes. El plan Pro cuesta ${formatPrice(PRICES.monthly)} por mes o ${formatPrice(PRICES.yearly)} por año, y suma pedidos ilimitados, pedidos de grupo y notificaciones al celular. Se contrata desde tu panel.` },
  { q: '¿El cliente tiene que descargar una app?', a: 'No. Escanea el QR con la cámara y se abre en el navegador del celular.' },
  { q: '¿Cómo se cobra?', a: 'En la caja, como siempre: efectivo, tarjeta, transferencia o lo que uses. La app solo te dice cuánto cobrar y avisa a la cocina cuando está pagado.' },
  { q: '¿Qué necesito en el local?', a: 'Un celular o una compu para la caja. Una tablet para la cocina y una tele para el llamador son opcionales, pero suman mucho.' },
  { q: '¿Puedo cambiar precios o ingredientes?', a: 'Sí, desde el panel y en cualquier momento. Los QR impresos siguen sirviendo, no hay que reimprimir nada.' },
  { q: '¿Le llega el aviso al cliente?', a: 'En Android, si acepta las notificaciones, le llega aunque tenga la pantalla apagada. En iPhone suena y vibra mientras tenga la página abierta, y además el número sale en la tele del local.' },
  { q: '¿Pueden pedir varios juntos?', a: 'Sí. Uno arma un pedido de grupo, pasa el link y cada uno suma lo suyo desde su celular. Sale un solo pedido y se paga todo junto en la caja.' },
  { q: '¿Puedo apagar los sonidos?', a: 'Sí. En Ajustes silenciás las pantallas del local y elegís si el celular del cliente suena y vibra cuando el pedido está listo.' },
  { q: '¿Cuánto tardo en empezar?', a: 'Creás tu cuenta con el nombre del local y ya arranca con un menú de ejemplo de fiambres. Lo ajustás a tu gusto, imprimís el QR y listo.' },
]

function Faq() {
  return (
    <section id="preguntas" className="scroll-mt-20">
      <div className="mx-auto max-w-3xl px-5 py-24">
        <SectionTitle eyebrow="Preguntas" title="Lo que todos preguntan" />
        <div className="mt-10 divide-y divide-line rounded-3xl bg-card ring-1 ring-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                {f.q}
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-paper transition group-open:rotate-45"><Icon name="plus" className="size-4" /></span>
              </summary>
              <p className="mt-3 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

function FinalCta({ logged }: { logged: boolean }) {
  return (
    <section className="px-5 pb-24">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-[2.5rem] bg-[var(--accent)] px-8 py-16 text-center text-white sm:px-16">
        <h2 className="mx-auto max-w-2xl font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-[1] font-extrabold tracking-tight">
          Menos fila para pedir, más sánguches saliendo.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-lg text-white/85">Probalo en tu local: en unos minutos tenés tu menú, tu QR y las pantallas funcionando.</p>
        <Link
          to={logged ? '/admin' : '/login?crear=1'}
          className="mt-9 inline-flex items-center gap-2 rounded-2xl bg-white px-7 py-4 text-lg font-bold text-[var(--accent)] shadow-xl transition active:scale-[.98]"
        >
          {logged ? 'Ir a mi panel' : 'Crear mi local'} <Icon name="next" className="size-5" />
        </Link>
      </div>
    </section>
  )
}

function SectionTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-bold uppercase tracking-[.2em] text-[var(--accent)]">{eyebrow}</p>
      <h2 className="mt-3 font-display text-[clamp(2rem,4.5vw,3rem)] leading-[1.02] font-extrabold tracking-tight">{title}</h2>
      {subtitle && <p className="mt-4 text-lg text-muted">{subtitle}</p>}
    </div>
  )
}
