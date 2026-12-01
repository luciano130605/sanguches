import { DAY_NAMES, WEEK_ORDER, closingTime, nextOpening, openBySchedule, type DayHours, type Schedule } from '../lib/hours'
import { useNow } from '../lib/hooks'
import { Icon, Toggle } from './ui'

const timeInput =
  'w-[8rem] rounded-lg border border-line bg-card px-2 py-1.5 text-[15px] tabular-nums outline-none focus:border-[var(--accent)] disabled:opacity-40'

/** Horario de la semana, día por día, y el interruptor de "abrir y cerrar solo". */
export default function ScheduleEditor({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const now = useNow(30_000)
  const setDay = (d: number, h: DayHours) => onChange({ ...value, days: value.days.map((x, i) => (i === d ? h : x)) })
  const copyToAll = (d: number) => {
    const h = value.days[d]
    if (h) onChange({ ...value, days: value.days.map((x) => (x ? { ...h } : x)) })
  }

  const firstOpen = WEEK_ORDER.find((d) => value.days[d])
  const open = openBySchedule(value, now)
  const status = open
    ? `Según este horario, ahora está abierto (cierra ${closingTime(value, now)}).`
    : `Según este horario, ahora está cerrado${nextOpening(value, now) ? ` (abre ${nextOpening(value, now)})` : ''}.`

  return (
    <fieldset className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <legend className="sr-only">Horario</legend>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 font-semibold"><Icon name="clock" className="size-4" /> Horario</p>
          <p className="mt-0.5 text-sm text-muted">
            {value.auto ? 'El local abre y cierra solo según este horario.' : 'Activalo para que el local abra y cierre solo, sin tocar el botón.'}
          </p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-semibold">
          <span className="hidden sm:inline">Abrir y cerrar automáticamente</span>
          <span className="sm:hidden">Automático</span>
          <Toggle checked={value.auto} onChange={(auto) => onChange({ ...value, auto })} label="Abrir y cerrar automáticamente" />
        </label>
      </div>

      <ul className="mt-4 divide-y divide-line">
        {WEEK_ORDER.map((d) => {
          const h = value.days[d]
          return (
            <li key={d} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <label className="flex w-32 items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={!!h}
                  onChange={(e) => setDay(d, e.target.checked ? { open: '11:00', close: '16:00' } : null)}
                  className="size-4 accent-[var(--accent)]"
                />
                {DAY_NAMES[d]}
              </label>
              {h ? (
                <>
                  <span className="flex items-center gap-1.5">
                    <input type="time" value={h.open} aria-label={`${DAY_NAMES[d]}: abre`} onChange={(e) => e.target.value && setDay(d, { ...h, open: e.target.value })} className={timeInput} />
                    <span className="text-muted">a</span>
                    <input type="time" value={h.close} aria-label={`${DAY_NAMES[d]}: cierra`} onChange={(e) => e.target.value && setDay(d, { ...h, close: e.target.value })} className={timeInput} />
                  </span>
                  {h.close <= h.open && <span className="text-xs text-muted">cierra al día siguiente</span>}
                  {d === firstOpen && (
                    <button type="button" onClick={() => copyToAll(d)} className="text-xs font-semibold text-muted underline underline-offset-2 hover:text-ink">
                      Copiar a todos los días abiertos
                    </button>
                  )}
                </>
              ) : (
                <span className="text-sm text-muted">Cerrado</span>
              )}
            </li>
          )
        })}
      </ul>

      <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${value.auto ? (open ? 'bg-emerald-50 text-emerald-800' : 'bg-paper text-muted') : 'bg-paper text-muted'}`}>
        {status} {!value.auto && 'Como el automático está apagado, manda el botón del panel.'}
      </p>
    </fieldset>
  )
}
