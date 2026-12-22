import { FastifyInstance } from 'fastify';
import { badRequest } from '../../lib/errors';
import { getBearerToken, verifyJwt } from '../../lib/jwt';
import { login } from './auth.service';

interface LoginBody {
  role?: unknown;
  username?: unknown;
  password?: unknown;
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  async function handleLogin(body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw badRequest('JSON body is required');
    }

    const input = body as LoginBody;
    return login({
      role: input.role,
      username: input.username,
      password: input.password,
    });
  }

  app.post('/auth/login', async (request) => {
    return handleLogin(request.body);
  });

  app.post('/auth', async (request) => {
    return handleLogin(request.body);
  });

  app.get('/auth/me', async (request) => {
    const token = getBearerToken(request.headers.authorization);
    const payload = verifyJwt(token);
    return {
      user: {
        id: payload.sub,
        role: payload.role,
        school_id: payload.school_id,
      },
      expires_at: payload.exp,
    };
  });
}
