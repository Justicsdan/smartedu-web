import { FastifyInstance } from 'fastify';
import { isAppError } from '../../lib/errors';
import { verifyJwt } from '../../lib/jwt';
import { executeProxy, ProxyRequest } from './proxy.service';

export async function proxyRoutes(app: FastifyInstance): Promise<void> {
  app.post('/db-proxy', async (request, reply) => {
    const headerToken = request.headers['x-auth-token'];
    const token = Array.isArray(headerToken) ? headerToken[0] : headerToken;
    if (!token) return reply.code(401).send({ error: 'Missing authorization token' });
    let payload;
    try { payload = verifyJwt(token); }
    catch { return reply.code(401).send({ error: 'Invalid or expired token' }); }
    try {
      const result = await executeProxy(payload, request.body as ProxyRequest);
      return reply.code(result.status).send({ data: result.data });
    } catch (error) {
      if (isAppError(error)) return reply.code(error.statusCode).send({ error: error.message });
      request.log.error(error);
      return reply.code(400).send({ error: error instanceof Error ? error.message : String(error) });
    }
  });
}
