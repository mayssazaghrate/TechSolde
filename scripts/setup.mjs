import { spawnSync } from 'node:child_process';

for (const cwd of [
  'TechSolde-M1',
  'TechSolde-M3/TechSolde-M3',
  'backend/commerce-service',
  'backend/promotion-service',
  'backend/alert-service',
  'frontend/admin-dashboard',
]) {
  console.log(cwd);
  const { status } = spawnSync(process.execPath, [process.env.npm_execpath, 'ci', '--no-audit', '--no-fund'], {
    cwd,
    stdio: 'inherit',
  });
  if (status !== 0) process.exit(1);
}
