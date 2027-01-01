import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'
import { buildServer } from './server.js'

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017'
const database = 'techsolde_promotions_test'
const users = {
  admin: { id: 1, name: 'Admin', roleId: 1 },
  client: { id: 2, name: 'Client', roleId: 2 },
  other: { id: 3, name: 'Autre', roleId: 2 },
}
const day = 86_400_000
const at = (days) => new Date(Date.now() + days * day).toISOString()
const period = { startsAt: at(-1), endsAt: at(1) }
const promotion = { name: 'Test', type: 'percent', value: 20, scope: 'all', ...period }
const coupon = { code: 'test10', type: 'percent', value: 10, ...period }
let server
let usersServer
let client

// Remplace le service M1 pendant les tests
function fakeUsers(req, res) {
  const user = users[req.headers.authorization?.replace('Bearer ', '')]
  res.statusCode = user ? 200 : 401
  res.end(JSON.stringify(user ?? { error: 'Connexion requise' }))
}

async function listen(target) {
  target.listen(0, '127.0.0.1')
  await once(target, 'listening')
  return 'http://127.0.0.1:' + target.address().port
}

async function request(path, method, body, token) {
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/${path}`,
    {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: 'Bearer ' + token }),
      },
      body: JSON.stringify(body),
    },
  )
  const data = response.status === 204 ? null : await response.json()
  return { status: response.status, data }
}

async function api(path, method = 'GET', body, expected = 200, token = 'admin') {
  const { status, data } = await request(path, method, body, token)
  assert.equal(status, expected, JSON.stringify(data))
  return data
}

before(async () => {
  client = await new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }).connect()
  await client.db(database).dropDatabase()
  usersServer = createServer(fakeUsers)
  server = await buildServer({ uri, database, usersUrl: await listen(usersServer) })
  await listen(server)
})

after(async () => {
  server?.close()
  usersServer?.close()
  await client?.db(database).dropDatabase()
  await client?.close()
})

test('La gestion est réservée aux administrateurs', async () => {
  await api('promotions', 'GET', undefined, 401, null)
  await api('promotions', 'GET', undefined, 403, 'client')
  await api('coupons', 'POST', coupon, 403, 'client')
  await api('coupons/release', 'POST', { userId: 2, orderId: '1' }, 403, 'client')
  await api('promotions/active', 'GET', undefined, 200, null)
  await api('autre', 'GET', undefined, 404)
})

test('CRUD des promotions', async () => {
  const created = await api('promotions', 'POST', promotion, 201)
  const path = 'promotions/' + created.id
  assert.equal(created.status, 'active')
  assert.deepEqual(await api(path), created)
  assert.equal((await api(path, 'PUT', { ...promotion, name: 'Modifiée' })).name, 'Modifiée')
  assert.equal((await api(path, 'PATCH', { active: 0 })).status, 'disabled')
  assert.equal((await api('promotions/active')).length, 0)
  await api(path, 'DELETE', undefined, 204)
  await api(path, 'GET', undefined, 404)
})

test('Les données invalides sont refusées', async () => {
  await api('promotions', 'POST', { ...promotion, value: 101 }, 400)
  await api('promotions', 'POST', { ...promotion, value: -5 }, 400)
  await api('promotions', 'POST', { ...promotion, endsAt: at(-2) }, 400)
  await api('promotions', 'POST', { ...promotion, scope: 'product' }, 400)
  await api('coupons', 'POST', { ...coupon, code: 'a b' }, 400)
  await api('coupons', 'POST', { ...coupon, maxUses: 0 }, 400)
})

test('Le prix utilise la meilleure promotion applicable', async () => {
  const ids = []
  for (const data of [
    promotion,
    { ...promotion, type: 'fixed', value: 50, scope: 'product', targetId: 7 },
    { ...promotion, value: 90, scope: 'category', targetId: 'audio' },
    { ...promotion, value: 99, startsAt: at(1), endsAt: at(2) },
  ]) {
    ids.push((await api('promotions', 'POST', data, 201)).id)
  }
  const prices = await api(
    'promotions/price',
    'POST',
    {
      items: [
        { productId: 7, price: 100 },
        { productId: 8, price: 99.99 },
        { productId: 9, categoryId: 'audio', price: 200 },
        { productId: 7, price: 30 },
      ],
    },
    200,
    null,
  )
  assert.deepEqual(
    prices.map((item) => item.finalPrice),
    [50, 79.992, 20, 0],
  )
  for (const id of ids) await api('promotions/' + id, 'DELETE', undefined, 204)
})

test('Un coupon sert une fois par client puis devient épuisé', async () => {
  const { id } = await api('coupons', 'POST', { ...coupon, minAmount: 50, maxUses: 1 }, 201)
  await api('coupons', 'POST', coupon, 409)
  await api('coupons/validate', 'POST', { code: 'TEST10', amount: 20 }, 409, 'client')
  const quote = await api('coupons/validate', 'POST', { code: 'test10', amount: 200 }, 200, 'client')
  assert.deepEqual(quote, { code: 'TEST10', amount: 200, discount: 20, total: 180 })
  const order = { code: 'TEST10', amount: 200, orderId: 'A1' }
  await api('coupons/redeem', 'POST', order, 200, 'client')
  await api('coupons/redeem', 'POST', order, 200, 'client')
  assert.equal((await api('coupons/' + id)).usedCount, 1)
  await api('coupons/redeem', 'POST', { ...order, orderId: 'A2' }, 409, 'client')
  await api('coupons/validate', 'POST', order, 409, 'other')
  await api('coupons/' + id, 'DELETE', undefined, 409)
  await api('coupons/release', 'POST', { userId: 2, orderId: 'A1' })
  await api('coupons/validate', 'POST', order, 200, 'other')
  await api('coupons/' + id, 'DELETE', undefined, 204)
})

test('La limite tient avec deux demandes simultanées', async () => {
  const { id } = await api('coupons', 'POST', { ...coupon, maxUses: 1 }, 201)
  const results = await Promise.all(
    ['client', 'other'].map((token, index) =>
      request('coupons/redeem', 'POST', { code: 'TEST10', amount: 100, orderId: 'B' + index }, token),
    ),
  )
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409])
  assert.equal((await api('coupons/' + id)).usedCount, 1)
})
