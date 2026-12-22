# SmartEdu future server deployment

Status: prepared locally only. Do not deploy until revenue and migration test are ready.

Target:
1. One VPS controlled by DH Media Ltd.
2. Cloudflare DNS and proxy for api.smartedudh.com.
3. Caddy reverse proxy.
4. Fastify backend container.
5. PostgreSQL 17 container with named volume.
6. Daily pg_dump backup copied to Cloudflare R2.
7. Supabase Storage remains in phase one through backend storage module.

Migration order:
1. Provision VPS and Docker.
2. Copy repo and create deploy/.env from deploy/.env.example with real secrets on server only.
3. Start postgres only.
4. Run deploy/postgres-compat.sql on server PostgreSQL.
5. Dump Supabase public schema only and restore into server PostgreSQL.
6. Start backend and caddy.
7. Test health, auth roles, db proxy, chat, uploads, public school lookup.
8. Set frontend VITE_BACKEND_URL=https://api.smartedudh.com only after tests pass.
9. Keep Supabase as fallback during monitoring period.

Known unused Supabase dependent function: rpc_link_auth_user writes to auth.users and must not be used after migration. Backend auth does not call it.
