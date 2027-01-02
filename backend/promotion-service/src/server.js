import 'dotenv/config';
import { registerService } from '../../shared/consul.mjs';
import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';

const port = Number(process.env.PORT ?? 5003);

try {
  await connectDatabase();
  const server = app.listen(port, process.env.HOST || '0.0.0.0', () => {
    console.info(`Promotion Service listening at http://localhost:${port}`);
  });

  const registration = registerService('promotion-service', port).catch((error) => {
    console.warn('Consul registration failed:', error.message);
  });

  const shutdown = async (signal) => {
    console.info(`${signal} received; closing Promotion Service.`);
    const deregister = await registration;
    if (deregister) await deregister().catch((error) => console.warn(error.message));
    server.close(async (error) => {
      if (error) {
        console.error('Failed to close the HTTP server cleanly.', error);
        process.exitCode = 1;
      }
      await disconnectDatabase();
      process.exit();
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
} catch (error) {
  console.error('Promotion Service could not connect to MongoDB.', error.message);
  process.exitCode = 1;
}
