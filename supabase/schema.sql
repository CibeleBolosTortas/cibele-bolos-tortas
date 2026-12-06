-- =============================================================
-- Cibele Bolos & Tortas — banco de dados do site (Supabase)
-- Rode este arquivo inteiro no SQL Editor do projeto.
-- =============================================================

create extension if not exists pgcrypto;

-- -------------------------------------------------------------
-- 1. Administradores
-- -------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.admins enable row level security;
-- Sem policies: a tabela é acessada apenas pela função security definer acima.

-- -------------------------------------------------------------
-- 2. Categorias
-- -------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- -------------------------------------------------------------
-- 3. Produtos
-- -------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories (id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  price_cents integer not null default 0 check (price_cents >= 0),
  promo_price_cents integer check (
    promo_price_cents >= 0 and promo_price_cents <= price_cents
  ),
  image_url text,
  prep_days integer not null default 1 check (prep_days >= 0),
  active boolean not null default true,
  featured boolean not null default false,
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_active_sort_idx
  on public.products (active, sort_order);

create index if not exists products_category_idx
  on public.products (category_id);

-- -------------------------------------------------------------
-- 4. Configurações gerais
-- -------------------------------------------------------------
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  store_name text not null default 'Cibele Bolos & Tortas',
  whatsapp text not null default '5511975215908',
  address text,
  hours jsonb not null default '{}'::jsonb,
  delivery_fee_cents integer not null default 0,
  min_order_cents integer not null default 0,
  lead_time_days integer not null default 2,
  facebook_url text default 'https://www.facebook.com/cibelebolosetortas/',
  instagram_url text,
  updated_at timestamptz not null default now()
);

insert into public.settings (id)
values (1)
on conflict (id) do nothing;

-- -------------------------------------------------------------
-- 5. updated_at automático
-- -------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists settings_set_updated_at on public.settings;
create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- -------------------------------------------------------------
-- 6. Row Level Security
-- -------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.settings enable row level security;

-- Categorias: todos leem as ativas; admins gerenciam tudo.
drop policy if exists "Public read active categories" on public.categories;
create policy "Public read active categories"
  on public.categories
  for select
  to anon, authenticated
  using (active = true);

drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories"
  on public.categories
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Produtos: todos leem os ativos; admins gerenciam tudo.
drop policy if exists "Public read active products" on public.products;
create policy "Public read active products"
  on public.products
  for select
  to anon, authenticated
  using (active = true);

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products"
  on public.products
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Configurações: todos leem; admins atualizam.
drop policy if exists "Public read settings" on public.settings;
create policy "Public read settings"
  on public.settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins update settings" on public.settings;
create policy "Admins update settings"
  on public.settings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -------------------------------------------------------------
-- 7. Permissões
-- -------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.categories, public.products, public.settings
  to anon, authenticated;

grant insert, update, delete on public.categories, public.products
  to authenticated;

grant update on public.settings
  to authenticated;

-- -------------------------------------------------------------
-- 8. Storage das fotos dos produtos
-- -------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'produtos',
  'produtos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

drop policy if exists "Public read product images" on storage.objects;
create policy "Public read product images"
  on storage.objects
  for select
  using (bucket_id = 'produtos');

drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'produtos' and public.is_admin());

drop policy if exists "Admins update product images" on storage.objects;
create policy "Admins update product images"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'produtos' and public.is_admin())
  with check (bucket_id = 'produtos' and public.is_admin());

drop policy if exists "Admins delete product images" on storage.objects;
create policy "Admins delete product images"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'produtos' and public.is_admin());

-- -------------------------------------------------------------
-- 9. Categorias iniciais
-- -------------------------------------------------------------
insert into public.categories (name, slug, sort_order)
values
  ('Bolos', 'bolos', 1),
  ('Tortas', 'tortas', 2),
  ('Doces', 'doces', 3),
  ('Encomendas', 'encomendas', 4)
on conflict (slug) do nothing;

-- -------------------------------------------------------------
-- 10. Depois de criar o usuário em Authentication > Users,
--     libere o acesso de administrador rodando (trocando o e-mail):
--
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'seu-email@exemplo.com'
-- on conflict (user_id) do nothing;
-- -------------------------------------------------------------
