/**
 * Base en memoria con la misma forma que el driver de MongoDB, solo para las
 * operaciones que usa server/api.ts. Se activa con MONGODB_URI=memory: sirve
 * para probar sin Atlas (los datos se pierden al reiniciar el servidor).
 */

type Doc = Record<string, unknown>
type Filter = Record<string, unknown>

const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)))

function matchValue(value: unknown, cond: unknown): boolean {
  if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
    const c = cond as Record<string, unknown>
    const ops = Object.keys(c)
    if (ops.length && ops.every((k) => k.startsWith('$'))) {
      return ops.every((op) => {
        const arg = c[op]
        switch (op) {
          case '$in': return (arg as unknown[]).some((a) => matchValue(value, a))
          case '$ne': return !matchValue(value, arg)
          case '$gt': return value != null && (value as string) > (arg as string)
          case '$gte': return value != null && (value as string) >= (arg as string)
          case '$lt': return value != null && (value as string) < (arg as string)
          case '$lte': return value != null && (value as string) <= (arg as string)
          case '$exists': return (value !== undefined) === arg
          default: throw new Error(`memoryDb: operador ${op} no soportado`)
        }
      })
    }
  }
  if (Array.isArray(value) && !Array.isArray(cond)) return value.includes(cond)
  if (cond === null) return value === null || value === undefined
  return value === cond
}

const matches = (doc: Doc, filter: Filter) => Object.entries(filter).every(([k, cond]) => matchValue(doc[k], cond))

function applyUpdate(doc: Doc, update: Record<string, Record<string, unknown>>) {
  for (const [op, fields] of Object.entries(update)) {
    for (const [k, v] of Object.entries(fields)) {
      if (op === '$set') doc[k] = clone(v)
      else if (op === '$inc') doc[k] = ((doc[k] as number) ?? 0) + (v as number)
      else if (op === '$pull') {
        const arr = (doc[k] as unknown[]) ?? []
        doc[k] = arr.filter((x) => !matchValue(x, v))
      } else throw new Error(`memoryDb: update ${op} no soportado`)
    }
  }
}

type FindOptions = { sort?: Record<string, 1 | -1>; limit?: number }

function sortDocs(docs: Doc[], sort?: Record<string, 1 | -1>) {
  if (!sort) return docs
  const [[key, dir]] = Object.entries(sort)
  return [...docs].sort((a, b) => {
    const x = a[key] as string | number, y = b[key] as string | number
    if (x === y) return 0
    if (x == null) return 1
    if (y == null) return -1
    return (x < y ? -1 : 1) * dir
  })
}

class MemoryCollection {
  docs: Doc[] = []
  unique: string[] = []

  private checkUnique(doc: Doc, except?: Doc) {
    for (const key of ['_id', ...this.unique]) {
      if (doc[key] !== undefined && this.docs.some((d) => d !== except && d[key] === doc[key])) {
        throw Object.assign(new Error(`E11000 duplicate key: ${key}`), { code: 11000 })
      }
    }
  }

  async createIndex(spec: Record<string, number>, opts?: { unique?: boolean }) {
    if (opts?.unique) this.unique.push(...Object.keys(spec))
    return 'ok'
  }
  async findOne(filter: Filter) {
    return clone(this.docs.find((d) => matches(d, filter)) ?? null)
  }
  find(filter: Filter, opts: FindOptions = {}) {
    let out = sortDocs(this.docs.filter((d) => matches(d, filter)), opts.sort)
    if (opts.limit) out = out.slice(0, opts.limit)
    return { toArray: async () => clone(out) }
  }
  async countDocuments(filter: Filter) {
    return this.docs.filter((d) => matches(d, filter)).length
  }
  async insertOne(doc: Doc) {
    const d = clone(doc)
    this.checkUnique(d)
    this.docs.push(d)
    return { insertedId: d._id }
  }
  async insertMany(docs: Doc[]) {
    for (const d of docs) await this.insertOne(d)
    return { insertedCount: docs.length }
  }
  async replaceOne(filter: Filter, doc: Doc, opts: { upsert?: boolean } = {}) {
    const i = this.docs.findIndex((d) => matches(d, filter))
    if (i >= 0) {
      const next = clone(doc)
      this.checkUnique(next, this.docs[i])
      this.docs[i] = next
      return { matchedCount: 1 }
    }
    if (opts.upsert) await this.insertOne(doc)
    return { matchedCount: 0 }
  }
  async updateOne(filter: Filter, update: Record<string, Record<string, unknown>>) {
    const d = this.docs.find((x) => matches(x, filter))
    if (!d) return { matchedCount: 0, modifiedCount: 0 }
    const next = clone(d)
    applyUpdate(next, update)
    this.checkUnique(next, d)
    Object.assign(d, next)
    return { matchedCount: 1, modifiedCount: 1 }
  }
  async updateMany(filter: Filter, update: Record<string, Record<string, unknown>>) {
    const hits = this.docs.filter((x) => matches(x, filter))
    hits.forEach((d) => applyUpdate(d, update))
    return { matchedCount: hits.length, modifiedCount: hits.length }
  }
  async deleteOne(filter: Filter) {
    const i = this.docs.findIndex((d) => matches(d, filter))
    if (i >= 0) this.docs.splice(i, 1)
    return { deletedCount: i >= 0 ? 1 : 0 }
  }
  async deleteMany(filter: Filter) {
    const before = this.docs.length
    this.docs = this.docs.filter((d) => !matches(d, filter))
    return { deletedCount: before - this.docs.length }
  }
  async findOneAndUpdate(filter: Filter, update: Record<string, Record<string, unknown>>, opts: { upsert?: boolean } = {}) {
    let d = this.docs.find((x) => matches(x, filter))
    if (!d && opts.upsert) {
      d = clone(filter) as Doc
      this.docs.push(d)
    }
    if (!d) return null
    applyUpdate(d, update)
    return clone(d)
  }
}

export function createMemoryDb() {
  const cols = new Map<string, MemoryCollection>()
  return {
    collection(name: string) {
      if (!cols.has(name)) cols.set(name, new MemoryCollection())
      return cols.get(name)!
    },
  }
}
