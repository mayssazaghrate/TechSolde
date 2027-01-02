import { check, statusOf } from './validation.js'

// Opérations CRUD partagées par les promotions et les coupons
export function createCrud(db, name, parse, initial = {}) {
  const collection = db.collection(name)
  const counters = db.collection('counters')
  const output = ({ _id, ...item }) => ({ ...item, status: statusOf(item) })

  // One document, two API representations. Keep the fields queried by the
  // Express promotion service in the same atomic update as the M3 fields.
  function catalogue(data, id, previous = {}) {
    const fields = parse(data)
    const code = String(data.code ?? previous.code ?? ('AUTO-' + id)).trim().toUpperCase()
    const description = String(data.description ?? previous.description ?? '').slice(0, 1000)
    return {
      ...fields, code, description, updatedAt: new Date(), isActive: !!fields.active,
      discountType: fields.type === 'percent' ? 'percentage' : 'fixed',
      discountValue: fields.value, startDate: fields.startsAt,
      ...(name === 'promotions'
        ? { title: fields.name, endDate: fields.endsAt }
        : { expirationDate: fields.endsAt, usageLimit: fields.maxUses })
    }
  }

  async function nextId() {
    const counter = await counters.findOneAndUpdate(
      { _id: name },
      { $inc: { value: 1 } },
      { upsert: true, returnDocument: 'after' },
    )
    return counter.value
  }

  async function find(id) {
    const item = await collection.findOne({ id })
    check(item, 'Élément introuvable', 404)
    return item
  }

  return {
    collection,
    output,
    find,
    async list() {
      return (await collection.find().sort({ id: 1 }).toArray()).map(output)
    },
    async get(id) {
      return output(await find(id))
    },
    async create(data) {
      const id = await nextId()
      const item = { id, ...catalogue(data, id), ...initial, createdAt: new Date() }
      if (name === 'coupons' && data.initialUses != null) {
        check(Number.isSafeInteger(data.initialUses) && data.initialUses >= 0 &&
          (item.maxUses == null || data.initialUses <= item.maxUses), 'Compteur invalide')
        item.usedCount = data.initialUses
      }
      await collection.insertOne(item)
      return output(item)
    },
    async update(id, data) {
      const previous = await find(id)
      const fields = catalogue(data, id, previous)
      const filter = { id }
      if (name === 'coupons') {
        filter.usedCount = previous.usedCount
        if (data.initialUses != null && data.initialUses !== previous.usedCount) {
          check(Number.isSafeInteger(data.initialUses) && data.initialUses >= 0, 'Compteur invalide')
          const reserved = await db.collection('redemptions').countDocuments({ couponId: id })
          check(data.initialUses >= reserved, 'Utilisations liées à des commandes', 409)
          fields.usedCount = data.initialUses
        }
        check(fields.maxUses == null || (fields.usedCount ?? previous.usedCount) <= fields.maxUses, 'Quota insuffisant', 409)
      }
      const result = await collection.updateOne(filter, { $set: fields })
      check(result.matchedCount, 'Offre modifiée, actualisez la liste', 409)
      return output(await find(id))
    },
    async setActive(id, active) {
      check([0, 1].includes(active), 'Statut invalide')
      await find(id)
      await collection.updateOne({ id }, { $set: { active, isActive: !!active, updatedAt: new Date() } })
      return output(await find(id))
    },
    async remove(id) {
      await find(id)
      await collection.deleteOne({ id })
    },
  }
}
