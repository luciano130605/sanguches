import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import { Button, Field, Icon, Modal, PasswordInput } from './ui'

/** Botón "Eliminar" (al lado de "Salir") que borra la cuenta con todo, pidiendo la contraseña. */
export default function DeleteAccount({ shopName }: { shopName: string }) {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function close() {
    setOpen(false)
    setPassword('')
    setError(null)
  }

  async function confirm(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await store.deleteAccount(password)
      nav('/', { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="danger" className="mb-1.5" onClick={() => setOpen(true)}>
        <Icon name="trash" className="size-4" /> Eliminar
      </Button>

      <Modal open={open} onClose={close} title="¿Eliminar tu cuenta?">
        <form onSubmit={confirm} className="space-y-4">
          <p className="text-sm text-muted">
            Se borra todo lo de <b className="text-ink">{shopName}</b>: menú, pedidos y calificaciones. Los QR impresos dejan de funcionar. No se puede deshacer.
          </p>
          <Field label="Escribí tu contraseña para confirmar">
            <PasswordInput required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
          </Field>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>Cancelar</Button>
            <Button type="submit" variant="destructive" disabled={busy || !password}>
              {busy ? 'Eliminando…' : 'Eliminar todo'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}
