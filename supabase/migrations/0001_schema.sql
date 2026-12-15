-- Good Karma rentals: schema
create extension if not exists pgcrypto;

-- Who may use the owner side
create table public.owners (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
insert into public.owners(email) values ('admin@goodkarma.com');

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.owners o where o.email = lower(coalesce(auth.jwt() ->> 'email','')))
$$;
revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to authenticated;

create table public.settings (
  id int primary key default 1 check (id = 1),
  business_name text not null default 'Good Karma Cars LLC',
  phone text default '',
  reply_email text default '',
  car_agreement text not null default '',
  room_agreement text not null default '',
  notify jsonb not null default '{"signed":true,"unsigned_2d":true,"day_before":true,"rent_reminders":true,"rent_unpaid":true,"deposit_held":true,"upkeep_due":false}',
  updated_at timestamptz not null default now()
);
insert into public.settings(id) values (1);

create table public.cars (
  id uuid primary key default gen_random_uuid(),
  year int, make text not null, model text not null,
  plate text not null default '', color text default '', vin text default '',
  monthly_rent numeric(10,2), deposit numeric(10,2),
  min_age int not null default 21,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.houses (
  id uuid primary key default gen_random_uuid(),
  name text not null, address text default '',
  floors int not null default 3 check (floors between 1 and 10),
  rules text not null default '',
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses(id) on delete cascade,
  floor int not null default 0,           -- 0 = ground
  name text not null,
  monthly_rent numeric(10,2), deposit numeric(10,2),
  sleeps int, min_age int not null default 18,
  for_rent boolean not null default true,
  archived boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.rooms(house_id, floor);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  dob date, phone text default '', email text default '',
  address text default '',
  license_number text default '', license_state text default '', license_exp date,
  insurer text default '', policy_no text default '', insurance_valid_to date,
  emergency_name text default '', emergency_relation text default '', emergency_phone text default '',
  tags text[] not null default '{}',
  private_note text not null default '',
  created_at timestamptz not null default now()
);

create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('car','room')),
  car_id uuid references public.cars(id),
  room_id uuid references public.rooms(id),
  person_id uuid references public.people(id),
  start_date date not null,
  months int not null check (months between 1 and 36),
  end_date date not null,
  monthly_rent numeric(10,2) not null default 0,
  deposit numeric(10,2) not null default 0,
  status text not null default 'invited' check (status in ('invited','signed','active','ended','cancelled')),
  agreement_text text not null default '',
  house_rules text not null default '',
  reminders boolean not null default true,
  token_hash text unique,
  token_expires timestamptz,
  signed_at timestamptz,
  signature_path text,
  stay jsonb not null default '{}',        -- people staying, arrival, pets, plate, employer
  keys_given_at timestamptz,
  keys_back_at timestamptz,
  end_reason text,
  created_at timestamptz not null default now(),
  check ((kind='car' and car_id is not null and room_id is null) or (kind='room' and room_id is not null and car_id is null))
);
create index on public.rentals(car_id, start_date);
create index on public.rentals(room_id, start_date);

create table public.rental_drivers (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals(id) on delete cascade,
  full_name text not null, phone text default '', dob date,
  license_number text default '', license_exp date,
  status text not null default 'invited' check (status in ('invited','signed','removed')),
  token_hash text unique, token_expires timestamptz,
  signed_at timestamptz, signature_path text,
  created_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid references public.rentals(id) on delete cascade,
  driver_id uuid references public.rental_drivers(id) on delete cascade,
  person_id uuid references public.people(id),
  kind text not null check (kind in ('license_front','license_back','insurance','id_front','id_back')),
  path text not null,
  delete_after date not null default (current_date + interval '7 years'),
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals(id) on delete cascade,
  kind text not null check (kind in ('rent','deposit','deposit_return','charge')),
  period date,                        -- first day of the rent month it covers
  amount numeric(10,2) not null,
  paid_on date not null default current_date,
  method text default '', reference text default '', note text default '',
  created_at timestamptz not null default now()
);

create table public.upkeep (
  id uuid primary key default gen_random_uuid(),
  car_id uuid references public.cars(id) on delete cascade,
  room_id uuid references public.rooms(id) on delete cascade,
  title text not null, due_date date, block boolean not null default true,
  cost numeric(10,2), notes text default '', done_at timestamptz,
  created_at timestamptz not null default now()
);

-- Row level security: only owners, via the website; customers go through edge functions.
do $$ declare t text; begin
  foreach t in array array['owners','settings','cars','houses','rooms','people','rentals','rental_drivers','documents','payments','upkeep'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
end $$;

-- Private bucket for licenses, IDs, insurance and signatures
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents','documents', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do nothing;
create policy owner_read_documents on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.is_owner());
create policy owner_write_documents on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.is_owner());
create policy owner_delete_documents on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.is_owner());
