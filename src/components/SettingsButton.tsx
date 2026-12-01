import { useState, type Dispatch, type SetStateAction } from 'react'
import { store } from '../lib/store'
import type { Catalog } from '../lib/types'
import { Button, Icon, Modal, Toggle } from './ui'

/** "Ajustes" del local: por ahora, silenciar todas las pantallas. */
export default function SettingsButton({ catalog, setCatalog, onError }: {
  catalog: Catalog
  setCatalog: Dispatch<SetStateAction<Catalog | null>>
  onError: (e: unknown) => void
}) {
  const [open, setOpen] = useState(false)
  const shop = catalog.shop
  const soundOn = !shop.muted

  function setSound(on: boolean) {
    setCatalog((c) => (c ? { ...c, shop: { ...c.shop, muted: !on } } : c))
    store.updateShop(shop.id, { muted: !on }).catch(onError)
  }

  return (
    <>
      <Button variant="ghost" className="mb-1.5" onClick={() => setOpen(true)}>
        <Icon name="settings" className="size-4" /> Ajustes
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Ajustes">
        <div className="space-y-4">
          <label className="flex items-center justify-between gap-4 rounded-2xl bg-paper px-4 py-3 ring-1 ring-line">
            <span>
              <span className="block font-semibold">Sonido en todas las pantallas</span>
              <span className="text-sm text-muted">
                {soundOn
                  ? 'Suenan el llamador y el aviso de “¡Listo!” en el celular del cliente.'
                  : 'Silenciado: ninguna pantalla hace ruido. El celular del cliente igual vibra.'}
              </span>
            </span>
            <Toggle checked={soundOn} onChange={setSound} label="Sonido en todas las pantallas" />
          </label>
          <p className="text-xs text-muted">Se aplica al instante en las pantallas que estén abiertas.</p>
          <div className="flex justify-end">
            <Button onClick={() => setOpen(false)}>Listo</Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
