import { hostname } from 'node:os';

function registry() {
  return process.env.CONSUL_URL || (process.env.CONSUL_HOST &&
    `http://${process.env.CONSUL_HOST}:${process.env.CONSUL_PORT || 8500}`);
}

async function consul(path, options = {}) {
  const base = registry().replace(/\/+$/, '');
  const response = await fetch(base + '/v1/' + path, { ...options, signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error('Consul returned HTTP ' + response.status);
  return response;
}

export async function registerService(name, port) {
  if (!registry()) return;
  const address = process.env.SERVICE_ADDRESS || '127.0.0.1';
  const id = [name, hostname(), port].join('-');
  const definition = {
    Name: name, ID: id, Address: address, Port: Number(port),
    Check: { HTTP: `http://${address}:${port}/health`, Interval: '5s', Timeout: '3s', DeregisterCriticalServiceAfter: '2m' }
  };
  // A dev agent forgets the catalogue on restart. Restore missing registrations
  // without resetting a healthy instance's check on each poll.
  let registered = false;
  async function ensureRegistered() {
    try {
      if (registered) {
        const entry = await consul('agent/service/' + encodeURIComponent(id));
        await entry.body?.cancel();
        return;
      }
      await consul('agent/service/register', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(definition)
      });
      registered = true;
      console.info('[Consul] Registered', id, definition.Check.HTTP);
    } catch (error) {
      registered = false;
      console.warn('[Consul]', id, error.message);
    }
  }
  await ensureRegistered();
  const timer = setInterval(ensureRegistered, 10000);
  timer.unref();
  return () => {
    clearInterval(timer);
    return consul('agent/service/deregister/' + encodeURIComponent(id), { method: 'PUT' });
  };
}

export function listenRegistered(server, name, port, host = process.env.HOST || '127.0.0.1') {
  server.listen(port, host, () => {
    console.info(`${name} listening on ${host}:${port}`);
    const registration = registerService(name, port);
    async function stop() {
      const deregister = await registration;
      if (deregister) await deregister().catch(error => console.warn(error.message));
      server.close();
    }
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
}

export async function databaseHealth(response, db) {
  response.setHeader('Content-Type', 'application/json');
  try {
    await db.command({ ping: 1 }, { timeoutMS: 2000 });
    response.end(JSON.stringify({ status: 'UP' }));
  } catch {
    response.statusCode = 503;
    response.end(JSON.stringify({ status: 'DOWN' }));
  }
}

export async function promotionEndpoint(fallback) {
  if (!registry()) return fallback;
  const response = await consul('health/service/promotion-service?passing=true');
  const instances = await response.json();
  const service = instances[0]?.Service;
  if (!service?.Address || !service.Port) throw new Error('No healthy Promotion Service instance.');
  return `http://${service.Address}:${service.Port}/api`;
}
