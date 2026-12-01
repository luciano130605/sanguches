import type { ReactNode } from 'react'

/** Envuelve algo que es del plan Pro: en Gratis se ve, pero bloqueado, con un botón para pasarse. */
export default function ProGate({ pro, onGoPro, label, children }: { pro: boolean; onGoPro?: () => void; label: string; children: ReactNode }) {
  if (pro) return <>{children}</>
  return (
    <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold tracking-wide text-paper">PRO</span>
          {label}
        </p>
        {onGoPro && (
          <button type="button" onClick={onGoPro} className="text-sm font-semibold underline underline-offset-4">
            Pasate a Pro
          </button>
        )}
      </div>
      <fieldset disabled aria-disabled className="pointer-events-none opacity-50 select-none">
        {children}
      </fieldset>
    </div>
  )
}

/** Pantalla completa de "esto es de Pro" (para pestañas enteras). */
export function ProLocked({ title, text, onGoPro }: { title: string; text: string; onGoPro?: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-3xl bg-card p-8 text-center ring-1 ring-line">
      <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-bold tracking-wide text-paper">PRO</span>
      <h2 className="mt-4 font-display text-2xl font-bold">{title}</h2>
      <p className="mt-2 text-muted">{text}</p>
      {onGoPro && (
        <button type="button" onClick={onGoPro} className="mt-6 w-full rounded-xl bg-ink px-4 py-3 font-semibold text-paper">
          Pasate a Pro
        </button>
      )}
    </div>
  )
}
