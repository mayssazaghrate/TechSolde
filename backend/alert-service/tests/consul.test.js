import { afterEach, expect, it, vi } from 'vitest';
import { registerService, promotionEndpoint } from '../../shared/consul.mjs';
import { fetchPromotionData } from '../src/services/promotion-client.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('registers an HTTP health check and deregisters the same instance', async () => {
  vi.stubEnv('CONSUL_URL', 'http://registry');
  vi.stubEnv('SERVICE_ADDRESS', 'alerts');
  const api = vi.fn().mockResolvedValue(new Response());
  vi.stubGlobal('fetch', api);
  const deregister = await registerService('alert-service', 5004);
  const definition = JSON.parse(api.mock.calls[0][1].body);
  expect(definition.Check.HTTP).toBe('http://alerts:5004/api/health');
  await deregister();
  expect(api.mock.calls[1][0]).toBe('http://registry/v1/agent/service/deregister/' + definition.ID);
});

it('uses one healthy instance per scan and fails safely when none is available', async () => {
  vi.stubEnv('CONSUL_URL', '');
  expect(await promotionEndpoint('direct')).toBe('direct');
  vi.stubEnv('CONSUL_URL', 'http://registry');
  const empty = { data: [], meta: { page: 1, totalPages: 0, totalItems: 0 } };
  const api = vi.fn()
    .mockResolvedValueOnce(Response.json([{ Service: { Address: 'offers', Port: 5003 } }]))
    .mockResolvedValueOnce(Response.json(empty))
    .mockResolvedValueOnce(Response.json(empty))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', api);
  expect(await fetchPromotionData()).toEqual({ promotions: [], coupons: [] });
  expect(api.mock.calls[0][0]).toBe('http://registry/v1/health/service/promotion-service?passing=true');
  expect(api.mock.calls[1][0]).toContain('http://offers:5003/api/promotions');
  expect(api.mock.calls[2][0]).toContain('http://offers:5003/api/coupons');
  await expect(fetchPromotionData()).rejects.toMatchObject({ status: 502 });
});
