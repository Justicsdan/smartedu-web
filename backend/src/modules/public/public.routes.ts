import { FastifyInstance } from 'fastify';
import { query } from '../../db/pool';
import { badRequest, notFound } from '../../lib/errors';

export async function publicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/public/schools/:code', async (request) => {
    const code = String((request.params as { code?: string }).code || '').trim().toLowerCase();
    if (!code || code.length > 80) throw badRequest('School code is required');
    const result = await query(
      `select id, school_code, name, logo_url, motto, location, address,
              official_phone, whatsapp, school_type, is_active,
              primary_color, secondary_color, accent_color
       from public.schools
       where lower(school_code) = $1
       limit 1`,
      [code],
    );
    const school = result.rows[0];
    if (!school) throw notFound('School not found');
    return { data: school };
  });
}
