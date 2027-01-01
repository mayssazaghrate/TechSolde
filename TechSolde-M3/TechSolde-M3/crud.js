import { check, statusOf } from './validation.js'

// Opérations CRUD partagées par les promotions et les coupons
export function createCrud(db, name, parse, initial = {}) {
  const collection = db.collection(name)
  const counters = db.collection('counters')
  const output = ({ _id, ...item }) => ({ ...item, status: statusOf(item) })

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
      const fields = parse(data)
      const item = { id: await nextId(), ...fields, ...initial }
      await collection.insertOne(item)
      return output(item)
    },
    async update(id, data) {
      await find(id)
      await collection.updateOne({ id }, { $set: parse(data) })
      return output(await find(id))
    },
    async setActive(id, active) {
      check([0, 1].includes(active), 'Statut invalide')
      await find(id)
      await collection.updateOne({ id }, { $set: { active } })
      return output(await find(id))
    },
    async remove(id) {
      await find(id)
      await collection.deleteOne({ id })
    },
  }
}
