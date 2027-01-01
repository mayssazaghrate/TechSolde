import { check, fail } from './validation.js'

// Les comptes et les jetons sont gérés par le service M1
export function createAuth(usersUrl) {
  async function call(path, options) {
    try {
      const response = await fetch(usersUrl + path, {
        ...options,
        signal: AbortSignal.timeout(5000),
      })
      return { status: response.status, data: await response.json() }
    } catch {
      fail('Service utilisateurs indisponible', 503)
    }
  }

  return {
    login(data) {
      return call('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
    },
    async currentUser(authorization) {
      check(authorization, 'Connexion requise', 401)
      const { status, data } = await call('/api/auth/me', {
        headers: { Authorization: authorization },
      })
      check(status !== 401, 'Connexion requise', 401)
      check(status === 200, 'Service utilisateurs indisponible', 503)
      return data
    },
  }
}
