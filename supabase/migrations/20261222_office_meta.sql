alter table public.uni_office_records add column if not exists meta jsonb not null default '{}'::jsonb;
