import { databaseHealth, listenRegistered } from '../../backend/shared/consul.mjs'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { MongoClient } from 'mongodb'
import { createAuth } from './auth.js'
import { createCoupons } from './coupons.js'
import { createPromotions } from './promotions.js'
import { check, fail } from './validation.js'

const file = (name, type) => ({
  type: type + '; charset=utf-8',
  content: readFileSync(new URL('./public/' + name, import.meta.url)),
})
const page = file('index.html', 'text/html')
const assets = {
  '/': page,
  '/login': page,
  '/dashboard': page,
  '/app.js': file('app.js', 'text/javascript'),
  '/csv.js': file('csv.js', 'text/javascript'),
  '/icons.js': file('icons.js', 'text/javascript'),
  '/style.css': file('style.css', 'text/css'),
}

async function readBody(req) {
  check(
    req.headers['content-type']?.split(';')[0] === 'application/json',
    'JSON requis',
    415,
  )
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    check(raw.length <= 32768, 'Requête trop longue', 413)
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    fail('JSON invalide')
  }
  check(data && typeof data === 'object' && !Array.isArray(data), 'JSON invalide')
  return data
}

// Chaque route : méthode, chemin, accès (public, user, admin), action, code HTTP
function createRoutes(auth, promotions, coupons) {
  const crudRoutes = (path, service) => [
    ['GET', path, 'admin', () => service.list()],
    ['POST', path, 'admin', ({ data }) => service.create(data), 201],
    ['GET', path + '/:id', 'admin', ({ id }) => service.get(id)],
    ['PUT', path + '/:id', 'admin', ({ id, data }) => service.update(id, data)],
    ['PATCH', path + '/:id', 'admin', ({ id, data }) => service.setActive(id, data.active)],
    ['DELETE', path + '/:id', 'admin', ({ id }) => service.remove(id), 204],
  ]
  return [
    ['GET', '/api/auth/me', 'user', ({ user }) => user],
    ['GET', '/api/promotions/active', 'public', () => promotions.active()],
    ['POST', '/api/promotions/price', 'public', ({ data }) => promotions.price(data)],
    ['POST', '/api/coupons/validate', 'user', ({ data, user }) => coupons.validate(data, user.roleId === 1 && Number.isSafeInteger(data.userId) ? { id: data.userId } : user)],
    ['POST', '/api/coupons/redeem', 'user', ({ data, user }) => coupons.redeem(data, user.roleId === 1 && Number.isSafeInteger(data.userId) ? { id: data.userId } : user)],
    ['POST', '/api/coupons/release', 'admin', ({ data }) => coupons.release(data)],
    ...crudRoutes('/api/promotions', promotions),
    ...crudRoutes('/api/coupons', coupons),
  ]
}

export async function buildServer({
  uri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  usersUrl = process.env.USERS_URL || 'http://127.0.0.1:3001',
  database = process.env.OFFERS_DB || 'techsolde_promotions',
} = {}) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
  const auth = createAuth(usersUrl)
  const db = client.db(database)
  let routes
  try {
    routes = createRoutes(auth, await createPromotions(db), await createCoupons(db))
  } catch (error) {
    await client.close()
    throw error
  }

  async function handle(req, path) {
    if (req.method === 'POST' && path === '/api/auth/login') {
      return auth.login(await readBody(req))
    }
    const id = Number(path.match(/\/([1-9]\d{0,14})$/)?.[1])
    const pattern = id ? path.replace(/\d+$/, ':id') : path
    const matches = routes.filter((route) => route[1] === pattern)
    check(matches.length, 'Route introuvable', 404)
    const route = matches.find(([method]) => method === req.method)
    check(route, 'Méthode non autorisée', 405)
    const [method, , access, action, status = 200] = route
    const user =
      access === 'public'
        ? null
        : await auth.currentUser(req.headers.authorization)
    check(
      access !== 'admin' || user.roleId === 1,
      'Accès administrateur requis',
      403,
    )
    const data = ['POST', 'PUT', 'PATCH'].includes(method)
      ? await readBody(req)
      : {}
    return { status, data: await action({ id, data, user }) }
  }

  const server = createServer(async (req, res) => {
    if (req.url === '/health') return databaseHealth(res, db)
    const path = req.url.split('?')[0]
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    )
    if (req.method === 'GET' && Object.hasOwn(assets, path)) {
      res.setHeader('Content-Type', assets[path].type)
      return res.end(assets[path].content)
    }
    let status
    let data
    try {
      ;({ status, data } = await handle(req, path))
    } catch (error) {
      if (error.code === 11000) {
        status = 409
        data = { error: 'Code ou coupon déjà utilisé' }
      } else {
        if (!error.status) console.error(error)
        status = error.status || 500
        data = { error: error.status ? error.message : 'Erreur interne' }
      }
    }
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(data))
  })
  server.on('close', () => client.close())
  return server
}

if (import.meta.main) {
  const server = await buildServer()
  listenRegistered(server, 'pricing-service', Number(process.env.PORT || 3003))
}
