create table if not exists public.uni_office_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  office text not null,
  student_name text,
  reference text,
  details text,
  amount numeric,
  status text not null default 'open',
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists uni_office_records_school_office_idx on public.uni_office_records(school_id, office, created_at desc);
