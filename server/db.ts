import { MongoClient, type Db } from 'mongodb'
import { createMemoryDb } from './memoryDb.js'

/**
 * Conexión a MongoDB. En Vercel cada función puede reusar la conexión entre
 * pedidos, así que la guardamos en una variable global.
 *
 * MONGODB_URI=memory usa una base en memoria (para probar sin Atlas; se
 * pierde al reiniciar).
 */

type Cached = { db: Promise<Db> | null }
const g = globalThis as unknown as { __sanguche_db?: Cached }
const cache: Cached = (g.__sanguche_db ??= { db: null })

export const DB_NAME = process.env.MONGODB_DB || 'sanguches'

export function getDb(): Promise<Db> {
  if (cache.db) return cache.db
  const uri = process.env.MONGODB_URI
  if (!uri) throw new HttpError(500, 'Falta configurar MONGODB_URI en el servidor.')

  cache.db = (async () => {
    const db = uri === 'memory' ? (createMemoryDb() as unknown as Db) : (await new MongoClient(uri).connect()).db(DB_NAME)
    await ensureIndexes(db)
    return db
  })().catch((e) => {
    cache.db = null // que el próximo pedido reintente
    throw e
  })
  return cache.db
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('shops').createIndex({ slug: 1 }, { unique: true }),
    db.collection('shops').createIndex({ ownerId: 1 }),
    ...['groups', 'options', 'presets', 'products', 'combos'].map((c) => db.collection(c).createIndex({ shopId: 1, position: 1 })),
    db.collection('orders').createIndex({ shopId: 1, createdAt: -1 }),
    db.collection('groupOrders').createIndex({ shopId: 1, status: 1 }),
  ])
  // Arreglo: una versión anterior guardó pedidos de grupo junto con los pasos del armado.
  await db.collection('groups').deleteMany({ hostToken: { $exists: true } })
}

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Mongo guarda `_id`; la app usa `id`. */
export function fromDoc<T>(doc: Record<string, unknown> | null): T | null {
  if (!doc) return null
  const { _id, ...rest } = doc
  return { id: _id, ...rest } as T
}

export const fromDocs = <T>(docs: Record<string, unknown>[]) => docs.map((d) => fromDoc<T>(d)!)
