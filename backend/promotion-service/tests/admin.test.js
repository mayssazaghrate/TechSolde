import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import app from '../src/app.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('delegates login and rechecks admin rights before redeeming', async () => {
  vi.stubEnv('IDENTITY_API_URL', 'http://identity/api');
  const identity = vi.fn();
  vi.stubGlobal('fetch', identity);
  const user = { roleId: 1, active: 1 };
  identity.mockResolvedValueOnce(Response.json({ token: 'demo', user }));
  const login = await request(app).post('/api/auth/login').send({ email: 'test@example.com', password: 'demo' }).expect(200);
  const redeem = () => request(app).post('/api/coupons/redeem').set('Authorization', 'Bearer ' + login.body.data.token).send({});
  await request(app).post('/api/coupons/redeem').send({}).expect(401);
  identity.mockResolvedValueOnce(Response.json(user));
  await redeem().expect(400); // Reached the request validator.
  expect(identity).toHaveBeenLastCalledWith('http://identity/api/auth/me', expect.objectContaining({ headers: { authorization: 'Bearer demo' } }));
  identity.mockResolvedValueOnce(Response.json({ roleId: 2, active: 1 }));
  await redeem().expect(403);
  identity.mockResolvedValueOnce(new Response(null, { status: 401 }));
  await redeem().expect(401);
  identity.mockRejectedValueOnce(new Error('offline'));
  await redeem().expect(503);
});
