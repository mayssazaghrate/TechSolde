import test, { before, after } from 'node:test'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import assert from 'node:assert/strict'
import { buildServer } from './server.js'
import { once } from 'node:events'

const password = 'Testing!1234'
let mongo,
  sequence = 0
before(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } })
})
after(async () => {
  await mongo?.stop()
})
async function setup(t) {
  const server = await buildServer({
    uri: mongo.getUri(),
    database: 'test_' + ++sequence,
    password,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  async function request(path, method = 'GET', body, expected = 200, token) {
    const r = await fetch(
      'http://127.0.0.1:' + server.address().port + '/api/' + path,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + (token ?? admin),
        },
        body: JSON.stringify(body),
      },
    )
    const data = r.status === 204 ? null : await r.json()
    assert.equal(r.status, expected, JSON.stringify(data))
    return data
  }
  const admin = (
    await request(
      'auth/login',
      'POST',
      { email: 'admin@techsolde.test', password },
      200,
      '',
    )
  ).token
  return request
}
const input = { name: 'Test', email: 'test@example.com', password, roleId: 1 }
test('Registration is client only and credentials stay private', async (t) => {
  const api = await setup(t)
  await api('users', 'GET', undefined, 401, 'invalid')
  const user = await api('auth/register', 'POST', input, 201, '')
  assert.equal(user.roleId, 2)
  assert.equal(user.digest, undefined)
  await api('auth/register', 'POST', input, 409)
  const { token } = await api('auth/login', 'POST', input)
  await api('roles', 'GET', undefined, 403, token)
  await api('users', 'POST', input, 403, token)
  await api('auth/login', 'POST', { ...input, password: 'wrong-password' }, 401)
})
test('Deactivation and reactivation revoke the original session', async (t) => {
  const api = await setup(t)
  const user = await api('users', 'POST', { ...input, roleId: 2 }, 201)
  const path = 'users/' + user.id
  assert.deepEqual(await api(path), user)
  const { token } = await api('auth/login', 'POST', input)
  await api('auth/me', 'GET', undefined, 200, token)
  assert.equal((await api(path, 'PATCH', { active: 0 })).active, 0)
  await api('auth/me', 'GET', undefined, 401, token)
  await api('auth/login', 'POST', input, 401)
  await api(path, 'PUT', { ...user, active: 0, name: 'New name' })
  await api(path, 'PATCH', { active: 1 })
  await api('auth/me', 'GET', undefined, 401, token)
  assert.equal((await api('auth/login', 'POST', input)).user.name, 'New name')
  await api('users/1', 'DELETE', undefined, 409)
  await api('users/1', 'PATCH', { active: 0 }, 409)
})
test('Permanent deletion frees the email and invalidates existing tokens', async (t) => {
  const api = await setup(t)
  const user = await api('auth/register', 'POST', input, 201)
  const path = 'users/' + user.id
  const { token } = await api('auth/login', 'POST', input)
  await api(path, 'DELETE', undefined, 403, token)
  await api(path, 'DELETE', undefined, 204)
  await api(path, 'GET', undefined, 404)
  await api('auth/login', 'POST', input, 401)
  const replacement = await api('auth/register', 'POST', input, 201)
  assert.notEqual(replacement.id, user.id)
  await api('auth/me', 'GET', undefined, 401, token)
})
test('Roles support CRUD and protect assignments and system roles', async (t) => {
  const api = await setup(t)
  const role = await api('roles', 'POST', { name: 'Test' }, 201)
  const path = 'roles/' + role.id
  assert.deepEqual(await api(path), role)
  await api(path, 'PUT', { name: 'Livreur' })
  assert.equal((await api(path)).name, 'Livreur')
  const u = await api('users', 'POST', { ...input, roleId: role.id }, 201)
  await api(path, 'DELETE', undefined, 409)
  await api('users/' + u.id, 'PUT', { ...u, roleId: 2 })
  await api(path, 'DELETE', undefined, 204)
  await api(path, 'GET', undefined, 404)
  await api('roles/2', 'DELETE', undefined, 409)
  await api('roles/1', 'PUT', { name: 'Other' }, 409)
})
test('Invalid requests and unassigned services are rejected', async (t) => {
  const api = await setup(t)
  await api('products', 'GET', undefined, 404)
  await api('users', 'POST', { ...input, email: 'invalid' }, 400)
  await api('users', 'POST', { ...input, roleId: 555 }, 400)
  await api('users', 'POST', { ...input, password: '123' }, 400)
  await api('users/1', 'PUT', { ...input, roleId: 2, active: 1 }, 409)
})
