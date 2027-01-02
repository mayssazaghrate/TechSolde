// The identity service owns credentials and token revocation. Local coursework can run standalone.
function reject(response, status, message) {
  return response.status(status).json({ success: false, error: { message } });
}

async function identity(path, options, url = process.env.IDENTITY_API_URL) {
  const base = url.replace(/\/+$/, '');
  return fetch(base + '/auth/' + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(4000) });
}

export async function requireAdmin(request, response, next, url = process.env.IDENTITY_API_URL) {
  if (!url) return next();
  const authorization = request.get('Authorization');
  if (!/^Bearer \S+$/.test(authorization || '')) return reject(response, 401, 'Sign in as an administrator.');
  try {
    const result = await identity('me', { headers: { authorization } }, url);
    if (result.status === 401) return reject(response, 401, 'Sign in again. Your session is invalid or expired.');
    if (!result.ok) return reject(response, 503, 'Identity verification unavailable.');
    const user = await result.json();
    if (user.roleId !== 1 || user.active !== 1) return reject(response, 403, 'Administrator access required.');
  } catch {
    return reject(response, 503, 'Identity verification unavailable.');
  }
  next();
}

// Same-origin for the dashboard's API client, even when the identity service has no browser CORS.
export async function login(request, response) {
  if (!process.env.IDENTITY_API_URL) return reject(response, 404, 'Login is not configured.');
  const { email, password } = request.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') return reject(response, 400, 'Enter email and password.');
  response.set('Cache-Control', 'no-store');
  try {
    const result = await identity('login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password })
    });
    if (result.status === 429) return reject(response, 429, 'Too many attempts. Try again later.');
    if (result.status >= 500) return reject(response, 503, 'Login unavailable.');
    if (!result.ok) return reject(response, 401, 'Check your email and password.');
    const { token, user } = await result.json();
    if (!token || user?.roleId !== 1 || user.active !== 1) return reject(response, 403, 'Administrator access required.');
    return response.json({ success: true, data: { token } });
  } catch {
    return reject(response, 503, 'Login unavailable.');
  }
}
