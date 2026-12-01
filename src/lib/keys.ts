// Lo que guarda el celular del cliente (no hace falta cuenta).

export const NAME_KEY = 'sanguche:nombre'
/** Carrito en curso (se borra al cerrar la pestaña). */
export const cartKey = (slug: string) => `sanguche:carrito:${slug}`
/** Último pedido confirmado, para mostrar "Tu pedido #3" al volver. */
export const lastOrderKey = (slug: string) => `sanguche:ultimo:${slug}`
/** Lo último que se pidió, para "Repetir mi último pedido" y "Cancelar y corregir". */
export const lastCartKey = (slug: string) => `sanguche:ultimo-carrito:${slug}`

/** Pedido de grupo: quién soy en ese grupo (y el token si lo organizo). */
export const groupKey = (groupId: string) => `sanguche:grupo:${groupId}`
/** Lo que estoy armando para sumar a un grupo (aparte de mi carrito normal). */
export const groupCartKey = (slug: string, groupId: string) => `sanguche:carrito:${slug}:grupo:${groupId}`

export type GroupMe = { memberId: string; hostToken?: string }

/** Mi identidad en el grupo; la crea si no existe. */
export function groupMe(groupId: string): GroupMe {
  try {
    const saved = JSON.parse(localStorage.getItem(groupKey(groupId)) ?? 'null') as GroupMe | null
    if (saved?.memberId) return saved
  } catch { /* datos viejos */ }
  const me = { memberId: crypto.randomUUID() }
  try { localStorage.setItem(groupKey(groupId), JSON.stringify(me)) } catch { /* sin espacio */ }
  return me
}

export function saveGroupHost(groupId: string, hostToken: string) {
  const me = { memberId: crypto.randomUUID(), hostToken }
  try { localStorage.setItem(groupKey(groupId), JSON.stringify(me)) } catch { /* sin espacio */ }
  return me
}
