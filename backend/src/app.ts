import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { env } from './config/env';
import { checkDatabaseConnection } from './db/pool';
import { isAppError } from './lib/errors';
import { authRoutes } from './modules/auth/auth.routes';
import { proxyRoutes } from './modules/proxy/proxy.routes';
import { chatRoutes } from './modules/chat/chat.routes';
import { storageRoutes } from './modules/storage/storage.routes';
import { publicRoutes } from './modules/public/public.routes';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.logLevel,
    },
    trustProxy: true,
    bodyLimit: 10 * 1024 * 1024,
  });

  await app.register(cors, {
    origin(origin, callback) {
      const isLocalDevOrigin = env.nodeEnv !== 'production'
        && Boolean(origin)
        && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin as string);
      if (!origin || env.corsOrigins.includes(origin) || isLocalDevOrigin) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'), false);
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-auth-token', 'apikey', 'x-upsert'],
  });

  app.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      error: {
        code: 'NOT_FOUND',
        message: `Route not found: ${request.method} ${request.url}`,
      },
    });
  });

  app.setErrorHandler((error, request, reply) => {
    if (isAppError(error)) {
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      });
    }

    const statusCode = (error as { statusCode?: number }).statusCode;

    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: {
          code: 'REQUEST_ERROR',
          message: error instanceof Error ? error.message : 'Request error',
        },
      });
    }

    request.log.error(error);

    return reply.code(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      },
    });
  });

  app.get('/health', async () => {
    return {
      ok: true,
      service: 'smartedu-backend',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    };
  });

  app.get('/health/db', async (request, reply) => {
    try {
      const ok = await checkDatabaseConnection();
      return {
        ok,
        database: ok ? 'connected' : 'unavailable',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      request.log.error(error);
      return reply.code(503).send({
        ok: false,
        database: 'unavailable',
        timestamp: new Date().toISOString(),
      });
    }
  });

  await app.register(authRoutes);
  await app.register(proxyRoutes);
  await app.register(chatRoutes);
  await app.register(storageRoutes);
  await app.register(publicRoutes);

  return app;
}
