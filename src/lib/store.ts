import { apiStore } from './apiStore'
import { localStore } from './localStore'
import type { Store } from './types'

/**
 * VITE_BACKEND=mongo → usa la API (/api, con MongoDB). Así está en Vercel.
 * Sin esa variable → modo demo (datos en el navegador o en .demo-db.json).
 */
export const store: Store = import.meta.env.VITE_BACKEND === 'mongo' ? apiStore : localStore
