import { FastifyInstance } from 'fastify';
import { isAppError } from '../../lib/errors';
import { verifyJwt } from '../../lib/jwt';
import { chat, ChatInput } from './chat.service';

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.post('/chat-ai', async (request, reply) => {
    const headerToken = request.headers['x-auth-token'];
    const token = Array.isArray(headerToken) ? headerToken[0] : headerToken;
    if (!token) return reply.code(401).send({ error: 'Missing authorization token' });
    try { verifyJwt(token); }
    catch { return reply.code(401).send({ error: 'Invalid or expired token' }); }
    try {
      const result = await chat(request.body as ChatInput);
      return reply.code(200).send(result);
    } catch (error) {
      if (isAppError(error)) return reply.code(error.statusCode).send({ error: error.message });
      request.log.error(error);
      return reply.code(500).send({ error: error instanceof Error ? error.message : 'Internal server error' });
    }
  });
}
