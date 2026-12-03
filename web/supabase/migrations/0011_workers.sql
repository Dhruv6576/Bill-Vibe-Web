-- Workers on a fixed monthly salary. Every working day counts as present; only exceptions are stored.
-- Salary maths lives in the app (src/lib/salary.ts); the database keeps the facts.

create table worker (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  phone text,
  monthly_salary_paise bigint not null check (monthly_salary_paise >= 0),
  start_time time not null default '09:00',
  end_time time not null default '19:00',
  weekly_off smallint check (weekly_off between 0 and 6), -- 0 = Sunday; null = no weekly off
  joined_on date not null,
  left_on date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_time > start_time),
  check (left_on is null or left_on >= joined_on)
);

-- One exception per worker per day. 'present' puts the day back to normal.
create table worker_day (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references worker (id),
  date date not null,
  kind text not null check (kind in ('present', 'absent', 'half_day', 'short', 'overtime', 'paid_leave')),
  hours numeric(4, 2) check (hours is null or (hours > 0 and hours <= 16)),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (worker_id, date),
  check ((kind in ('short', 'overtime')) = (hours is not null))
);

create table worker_payment (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references worker (id),
  date date not null,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'), -- the salary month it counts against
  kind text not null check (kind in ('advance', 'salary')),
  amount_paise bigint not null check (amount_paise > 0),
  mode text not null check (mode in ('cash', 'bank', 'upi', 'cheque')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index worker_payment_worker_idx on worker_payment (worker_id);

do $$
declare t text;
begin
  foreach t in array array['worker', 'worker_day', 'worker_payment'] loop
    execute format('alter table %I enable row level security', t);
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('create policy owner_all on %I for all to authenticated using (is_owner()) with check (is_owner())', t);
    execute format('create trigger %I_audit after insert or update or delete on %I for each row execute function audit_trigger()', t, t);
    execute format('create trigger %I_updated_at before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;
