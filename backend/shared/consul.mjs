import { hostname } from 'node:os';

async function consul(path, options = {}) {
  const base = process.env.CONSUL_URL.replace(/\/+$/, '');
  const response = await fetch(base + '/v1/' + path, { ...options, signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error('Consul returned HTTP ' + response.status);
  return response;
}

export async function registerService(name, port) {
  if (!process.env.CONSUL_URL) return;
  const address = process.env.SERVICE_ADDRESS || '127.0.0.1';
  const id = [name, hostname(), port].join('-');
  await consul('agent/service/register', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      Name: name, ID: id, Address: address, Port: port,
      Check: { HTTP: `http://${address}:${port}/api/health`, Interval: '10s', Timeout: '5s', DeregisterCriticalServiceAfter: '2m' }
    })
  });
  return () => consul('agent/service/deregister/' + encodeURIComponent(id), { method: 'PUT' });
}

export async function promotionEndpoint(fallback) {
  if (!process.env.CONSUL_URL) return fallback;
  const response = await consul('health/service/promotion-service?passing=true');
  const instances = await response.json();
  const service = instances[0]?.Service;
  if (!service?.Address || !service.Port) throw new Error('No healthy Promotion Service instance.');
  return `http://${service.Address}:${service.Port}/api`;
}
