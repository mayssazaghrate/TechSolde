import { databaseHealth, listenRegistered } from '../backend/shared/consul.mjs'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { MongoClient } from 'mongodb'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { SignJWT, jwtVerify } from 'jose'

const derive = promisify(scrypt)
const random = () => randomBytes(32).toString('hex')
function check(condition, message = 'Données invalides', status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}
function field(value, max = 80) {
  check(typeof value === 'string' && value.trim() && value.trim().length <= max)
  return value.trim()
}
function emailOf(value) {
  const email = field(value, 254).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Adresse e-mail invalide')
  return email
}
async function hash(password, salt = random()) {
  check(
    typeof password === 'string' &&
      password.length >= 8 &&
      password.length <= 128,
    'Mot de passe de 8 à 128 caractères requis',
  )
  return salt + ':' + (await derive(password, salt, 64)).toString('hex')
}
async function body(req) {
  check(
    req.headers['content-type']?.split(';')[0] === 'application/json',
    'JSON requis',
    415,
  )
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    check(raw.length <= 16384, 'Requête trop longue', 413)
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    check(false, 'JSON invalide')
  }
  check(data && typeof data === 'object' && !Array.isArray(data))
  return data
}
const assets = new Map(
  [
    ['/', 'index.html', 'text/html'],
    ['/app.js', 'app.js', 'text/javascript'],
    ['/style.css', 'style.css', 'text/css'],
  ].map(([url, file, type]) => [
    url,
    {
      type,
      content: readFileSync(new URL('./public/' + file, import.meta.url)),
    },
  ]),
)

import contract from './contract.js'
for (const route of ['/login', '/register', '/dashboard']) {
  assets.set(route, assets.get('/'))
}
assets.set('/openapi.json', {
  type: 'application/json',
  content: JSON.stringify(contract, null, 2),
})

export async function buildServer({
  uri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  database,
  password,
  secret = random(),
  demo = false,
} = {}) {
  const key = Buffer.from(secret)
  check(key.length >= 32, 'JWT_SECRET trop court')
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
  const db = client.db(database || (demo ? 'techsolde_demo' : 'techsolde'))
  const accounts = db.collection('users')
  const roles = db.collection('roles')
  const counters = db.collection('counters')
  const role = (id) => roles.findOne({ id }, { projection: { _id: 0 } })
  const listUsers = (filter = {}) =>
    accounts.aggregate([
      { $match: filter },
      { $sort: { id: 1 } },
      {
        $lookup: {
          from: 'roles',
          localField: 'roleId',
          foreignField: 'id',
          as: 'roles',
        },
      },
      {
        $project: {
          _id: 0,
          id: 1,
          name: 1,
          email: 1,
          active: 1,
          roleId: 1,
          role: { $first: '$roles.name' },
        },
      },
    ])
  const user = (id) => listUsers({ id }).next()
  async function nextId(collection) {
    const counter = await counters.findOneAndUpdate(
      { _id: collection },
      { $inc: { value: 1 } },
      { upsert: true, returnDocument: 'after' },
    )
    return counter.value
  }
  async function addUser(name, email, roleId, digest, active = 1) {
    const id = await nextId('users')
    await accounts.insertOne({
      id,
      name,
      email,
      roleId,
      digest,
      active,
      version: 1,
    })
    return user(id)
  }
  try {
    await accounts.createIndex({ id: 1 }, { unique: true })
    await accounts.createIndex({ email: 1 }, { unique: true })
    await accounts.createIndex({ roleId: 1 })
    await roles.createIndex({ id: 1 }, { unique: true })
    await roles.createIndex(
      { name: 1 },
      { unique: true, collation: { locale: 'fr', strength: 2 } },
    )
    if (!(await accounts.findOne({}))) {
      const names = ['Administrateur', 'Client']
      if (demo) names.push('Gestionnaire stock', 'Livreur')
      for (const [index, name] of names.entries()) {
        await roles.updateOne(
          { id: index + 1 },
          { $setOnInsert: { name } },
          { upsert: true },
        )
      }
      await counters.updateOne(
        { _id: 'roles' },
        { $max: { value: names.length } },
        { upsert: true },
      )
      await addUser(
        'Admin TechSolde',
        'admin@techsolde.test',
        1,
        await hash(password),
      )
      if (demo) {
        const digest = await hash(random())
        for (const [name, roleId] of [
          ['Inès Ben Ali', 2],
          ['Youssef Mansour', 3],
          ['Lina Trabelsi', 2],
          ['Aziz Gharbi', 4],
          ['Sarra Khelifi', 2],
          ['Sami Haddad', 2],
        ]) {
          const email =
            name
              .split(' ')[0]
              .normalize('NFD')
              .replace(/\p{M}/gu, '')
              .toLowerCase() + '@example.com'
          await addUser(
            name,
            email,
            roleId,
            digest,
            name === 'Aziz Gharbi' ? 0 : 1,
          )
        }
      }
    }
  } catch (error) {
    await client.close()
    throw error
  }
  // Serialize admin mutations so assignment cannot race role deletion in this process.
  let writes = Promise.resolve()
  const attempts = new Map()
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0],
      method = req.method
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    )
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    function send(data, status = 200) {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    if (method === 'GET' && path === '/health') return databaseHealth(res, db)
    let release
    try {
      if (method === 'GET' && assets.has(path)) {
        const { type, content } = assets.get(path)
        res.setHeader('Content-Type', type + '; charset=utf-8')
        return res.end(content)
      }
      if (
        method === 'POST' &&
        ['/api/auth/login', '/api/auth/register'].includes(path)
      ) {
        const ip = req.socket.remoteAddress
        const recent = (attempts.get(ip) || []).filter(
          (time) => Date.now() - time < 60000,
        )
        check(recent.length < 30, 'Réessayez dans une minute', 429)
        attempts.set(ip, [...recent, Date.now()])
        const data = await body(req)
        const email = emailOf(data.email)
        if (path.endsWith('/register')) {
          const digest = await hash(data.password)
          return send(await addUser(field(data.name), email, 2, digest), 201)
        }
        const row = await accounts.findOne({ email })
        const digest = await hash(data.password, row?.digest.split(':')[0])
        check(
          row?.active &&
            timingSafeEqual(Buffer.from(digest), Buffer.from(row.digest)),
          'Identifiants invalides ou compte désactivé',
          401,
        )
        const token = await new SignJWT({
          version: row.version,
          roleId: row.roleId,
        })
          .setProtectedHeader({ alg: 'HS256' })
          .setSubject(String(row.id))
          .setIssuer('techsolde-users')
          .setIssuedAt()
          .setExpirationTime('1h')
          .sign(key)
        return send({ token, user: await user(row.id) })
      }
      const match = path.match(
        /^\/api\/(users|roles|auth\/me)(?:\/([1-9]\d*))?$/,
      )
      check(match, 'Route introuvable', 404)
      const [, resource, rawId] = match,
        id = Number(rawId || 0)
      check(Number.isSafeInteger(id))
      const data = ['POST', 'PUT', 'PATCH'].includes(method) ? await body(req) : {}
      const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
      const verified = await jwtVerify(token || '', key, {
        algorithms: ['HS256'],
        issuer: 'techsolde-users',
      }).catch(() => null)
      if (verified && method !== 'GET') {
        const previous = writes
        writes = new Promise((resolve) => {
          release = resolve
        })
        await previous
      }
      const actor =
        verified &&
        (await accounts.findOne({
          id: Number(verified.payload.sub),
          version: verified.payload.version,
          active: 1,
        }))
      check(actor, 'Connexion requise', 401)
      if (resource === 'auth/me') {
        check(method === 'GET' && !id, 'Route introuvable', 404)
        return send(await user(actor.id))
      }
      check(actor.roleId === 1, 'Accès administrateur requis', 403)
      const users = resource === 'users'
      const current = id && (await (users ? user(id) : role(id)))
      check(!id || current, 'Élément introuvable', 404)
      if (method === 'GET') {
        if (id) return send(current)
        return send(
          await (
            users
              ? listUsers()
              : roles.find({}, { projection: { _id: 0 } }).sort({ id: 1 })
          ).toArray(),
        )
      }
      if (method === 'PATCH' && users && id) {
        const { active } = data
        check([0, 1].includes(active), 'Statut invalide')
        check(id !== actor.id || active === 1, 'Impossible de désactiver votre compte', 409)
        await accounts.updateOne(
          { id, active: { $ne: active } },
          { $set: { active }, $inc: { version: 1 } },
        )
        return send(await user(id))
      }
      if (method === 'DELETE' && id) {
        if (users) {
          check(id !== actor.id, 'Impossible de supprimer votre compte', 409)
          const result = await accounts.deleteOne({ id })
          check(result.deletedCount === 1, 'Compte introuvable', 404)
          return send(undefined, 204)
        }
        check(
          id > 2 && !(await accounts.findOne({ roleId: id })),
          'Rôle système ou attribué',
          409,
        )
        await roles.deleteOne({ id })
        return send(undefined, 204)
      }
      check(
        (method === 'POST' && !id) || (method === 'PUT' && id),
        'Méthode non autorisée',
        405,
      )
      const name = field(data.name)
      if (!users) {
        check(!id || id > 2, 'Rôle système protégé', 409)
        const roleId = id || (await nextId('roles'))
        if (id) await roles.updateOne({ id }, { $set: { name } })
        else await roles.insertOne({ id: roleId, name })
        return send({ id: roleId, name }, id ? 200 : 201)
      }
      const email = emailOf(data.email)
      check(
        Number.isSafeInteger(data.roleId) && (await role(data.roleId)),
        'Rôle invalide',
      )
      if (!id)
        return send(
          await addUser(name, email, data.roleId, await hash(data.password)),
          201,
        )
      check([0, 1].includes(data.active), 'Statut invalide')
      check(
        id !== actor.id || (data.roleId === 1 && data.active),
        'Conservez votre accès administrateur',
        409,
      )
      const { roleId, active } = data
      const revoke = current.roleId !== roleId || current.active !== active
      await accounts.updateOne(
        { id },
        {
          $set: { name, email, roleId, active },
          $inc: { version: revoke ? 1 : 0 },
        },
      )
      send(await user(id))
    } catch (error) {
      if (error.code === 11000)
        return send({ error: 'E-mail ou nom de rôle déjà utilisé' }, 409)
      if (!error.status) console.error(error)
      send(
        { error: error.status ? error.message : 'Erreur interne' },
        error.status || 500,
      )
    } finally {
      release?.()
    }
  })
  server.on('close', () => client.close())
  return server
}
if (import.meta.main) {
  const demo = process.argv.includes('--demo')
  const password = demo ? 'TechSolde2026!' : process.env.ADMIN_PASSWORD
  if (!demo && !password)
    throw Error('Définissez ADMIN_PASSWORD ou lancez npm run demo')
  const server = await buildServer({
    demo,
    database: process.env.USERS_DB,
    password,
    secret: process.env.JWT_SECRET,
  })
  listenRegistered(server, 'user-service', Number(process.env.PORT || (demo ? 3001 : 3000)))
}
