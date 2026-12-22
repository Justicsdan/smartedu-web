import { FastifyInstance } from 'fastify';
import { isAppError } from '../../lib/errors';
import { verifyJwt } from '../../lib/jwt';
import { readLocalStorageFile, uploadStorageFile } from './storage.service';

export async function storageRoutes(app: FastifyInstance): Promise<void> {
  app.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: 10 * 1024 * 1024 }, (_request, body, done) => done(null, body));
  app.get('/storage/public/:bucket/*', async (request, reply) => {
    try {
      const params = request.params as { bucket: string; '*': string };
      const result = await readLocalStorageFile(params.bucket, params['*']);
      return reply
        .header('Content-Type', result.contentType)
        .header('Cache-Control', 'public, max-age=86400')
        .send(result.body);
    } catch (error) {
      if (isAppError(error)) return reply.code(error.statusCode).send({ error: error.message });
      return reply.code(404).send({ error: 'File not found' });
    }
  });
  app.post('/storage/upload/:bucket/*', { bodyLimit: 10 * 1024 * 1024 }, async (request, reply) => {
    const headerToken = request.headers['x-auth-token'];
    const token = Array.isArray(headerToken) ? headerToken[0] : headerToken;
    if (!token) return reply.code(401).send({ error: 'Missing authorization token' });
    let payload;
    try { payload = verifyJwt(token); }
    catch { return reply.code(401).send({ error: 'Invalid or expired token' }); }
    try {
      const params = request.params as { bucket: string; '*': string };
      const result = await uploadStorageFile({
        bucket: params.bucket,
        path: params['*'],
        body: request.body as Buffer,
        contentType: String(request.headers['content-type'] || ''),
        payload,
      });
      return reply.code(200).send(result);
    } catch (error) {
      if (isAppError(error)) return reply.code(error.statusCode).send({ error: error.message });
      request.log.error(error);
      return reply.code(500).send({ error: error instanceof Error ? error.message : 'Internal server error' });
    }
  });
}
