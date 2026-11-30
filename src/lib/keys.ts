// Lo que guarda el celular del cliente (no hace falta cuenta).

export const NAME_KEY = 'sanguche:nombre'
/** Carrito en curso (se borra al cerrar la pestaña). */
export const cartKey = (slug: string) => `sanguche:carrito:${slug}`
/** Último pedido confirmado, para mostrar "Tu pedido #3" al volver. */
export const lastOrderKey = (slug: string) => `sanguche:ultimo:${slug}`
/** Lo último que se pidió, para "Repetir mi último pedido" y "Cancelar y corregir". */
export const lastCartKey = (slug: string) => `sanguche:ultimo-carrito:${slug}`
