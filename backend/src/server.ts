import { buildApp } from './app';
import { env } from './config/env';
import { closePool, warmPool } from './db/pool';

async function start(): Promise<void> {
  const app = await buildApp();

  let shuttingDown = false;

  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;

    app.log.info({ signal }, 'Shutting down server');

    try {
      await app.close();
      await closePool();
      process.exit(0);
    } catch (error) {
      app.log.error(error);
      process.exit(1);
    }
  }

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  try {
    await warmPool();
    app.log.info('Database pool warm');
    await app.listen({
      port: env.port,
      host: '0.0.0.0',
    });
  } catch (error) {
    app.log.error(error);
    await closePool();
    process.exit(1);
  }
}

void start();
