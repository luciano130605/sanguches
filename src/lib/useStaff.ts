import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { store } from './store'
import type { Order, OrderStatus, Shop } from './types'
import { usePolling } from './hooks'
import { pollMs, useLive } from './live'

/** Para caja y cocina: carga el local del dueño y los pedidos de hoy, en tiempo real. */
export function useStaff() {
  const nav = useNavigate()
  const [shop, setShop] = useState<Shop | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      if (!(await store.getSession())) return nav('/login', { replace: true })
      const s = await store.getMyShop()
      if (!s) return nav('/admin', { replace: true })
      setShop(s)
    })().catch((e) => setError((e as Error).message))
  }, [nav])

  const refresh = useCallback(async () => {
    if (!shop) return
    setOrders(await store.listTodayOrders(shop.id))
  }, [shop])

  // Los avisos (ej. "El cliente canceló este pedido") se ven unos segundos.
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 6000)
    return () => clearTimeout(t)
  }, [error])

  const live = useLive(shop ? { shop: shop.id } : null, () => { refresh().catch(() => {}) })
  usePolling(refresh, pollMs(live), [refresh])

  const setStatus = useCallback(
    async (id: string, status: OrderStatus) => {
      const now = new Date().toISOString()
      // Optimista: la pantalla responde al toque.
      setOrders((list) =>
        list.map((o) =>
          o.id === id
            ? { ...o, status, paidAt: status === 'paid' ? now : o.paidAt, readyAt: status === 'ready' ? now : o.readyAt }
            : o,
        ),
      )
      try {
        await store.setOrderStatus(id, status)
      } catch (e) {
        await refresh().catch(() => {})
        setError((e as Error).message)
      }
    },
    [refresh],
  )

  return { shop, orders, error, setStatus, live }
}
