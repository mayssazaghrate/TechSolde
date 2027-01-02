import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:net';
import { seed } from './seed.mjs';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const prefix = 'techsolde_studio_';
const url = (port) => 'http://127.0.0.1:' + port;
const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

function start(cwd, port, args, extra) {
  const child = spawn(process.execPath, args, {
    cwd,
    windowsHide: true,
    stdio: 'inherit',
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), ...extra },
  });
  children.add(child);
  child.on('exit', () => {
    children.delete(child);
    if (!stopping) {
      console.error('Arrêt inattendu', cwd);
      stop(1);
    }
  });
}
async function ready(endpoint) {
  for (let i = 0; i < 100 && !stopping; i++) {
    try {
      if ((await fetch(endpoint, { signal: AbortSignal.timeout(1500) })).ok) return;
    } catch {}
    await delay(250);
  }
  throw new Error('Service indisponible sur ' + endpoint);
}
try {
  for (const port of [3001, 3003, 5103, 5104, 3100, 5180]) {
    await new Promise((resolve, reject) => {
      const probe = createServer();
      probe.once('error', reject);
      probe.listen(port, '127.0.0.1', () => probe.close(resolve));
    });
  }
  const api = { IDENTITY_API_URL: url(3001) + '/api', M3_API_URL: url(3003) + '/api' };
  start('TechSolde-M1', 3001, ['server.js', '--demo'], { MONGODB_URI: uri, USERS_DB: prefix + 'users' });
  start('TechSolde-M3/TechSolde-M3', 3003, ['server.js'], {
    MONGODB_URI: uri,
    OFFERS_DB: prefix + 'offers',
    USERS_URL: url(3001),
  });
  start('backend/promotion-service', 5103, ['src/server.js'], {
    ...api,
    MONGODB_URI: uri + '/' + prefix + 'offers',
  });
  start('backend/alert-service', 5104, ['src/server.js'], {
    ...api,
    MONGODB_URI: uri + '/' + prefix + 'alerts',
    PROMOTION_API_URL: url(5103) + '/api',
    AUTO_SCAN_INTERVAL_MINUTES: '10',
  });
  start('backend/commerce-service', 3100, ['server.js'], {
    ...api,
    MONGO_URI: uri + '/' + prefix + 'shop',
    ALERT_URL: url(5104),
    OFFERS_URL: url(5103),
  });
  await Promise.all(
    ['/login', '/health', '/api/health', '/api/health', '/health'].map((path, index) =>
      ready(url([3001, 3003, 5103, 5104, 3100][index]) + path),
    ),
  );
  if (process.env.DEMO_SEED !== '0') await seed(uri, prefix, url(3100));
  if (!stopping)
    start(
      'frontend/admin-dashboard',
      5180,
      ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5180', '--strictPort'],
      { VITE_STUDIO: 'true' },
    );
} catch (error) {
  if (!stopping) console.error(error);
  stop(1);
}
