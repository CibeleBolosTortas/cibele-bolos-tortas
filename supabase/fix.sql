-- =============================================================
-- Cibele Bolos & Tortas — correção final do banco
-- Pode rodar mais de uma vez sem problema.
-- =============================================================

-- 1. Dados iniciais
insert into public.settings (id) values (1) on conflict (id) do nothing;

insert into public.categories (name, slug, sort_order)
values
  ('Bolos', 'bolos', 1),
  ('Tortas', 'tortas', 2),
  ('Doces', 'doces', 3),
  ('Encomendas', 'encomendas', 4)
on conflict (slug) do nothing;

-- 2. RLS e políticas
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.settings enable row level security;

drop policy if exists "Public read active categories" on public.categories;
create policy "Public read active categories" on public.categories
  for select to anon, authenticated using (active = true);

drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories" on public.categories
  for all to authenticated using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Public read active products" on public.products;
create policy "Public read active products" on public.products
  for select to anon, authenticated using (active = true);

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products
  for all to authenticated using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Public read settings" on public.settings;
create policy "Public read settings" on public.settings
  for select to anon, authenticated using (true);

drop policy if exists "Admins update settings" on public.settings;
create policy "Admins update settings" on public.settings
  for update to authenticated using (public.is_admin())
  with check (public.is_admin());

-- 3. Permissões
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.settings
  to anon, authenticated;
grant insert, update, delete on public.categories, public.products
  to authenticated;
grant update on public.settings to authenticated;

-- 4. Fotos dos produtos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'produtos', 'produtos', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

drop policy if exists "Public read product images" on storage.objects;
create policy "Public read product images" on storage.objects
  for select using (bucket_id = 'produtos');

drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'produtos' and public.is_admin());

drop policy if exists "Admins update product images" on storage.objects;
create policy "Admins update product images" on storage.objects
  for update to authenticated
  using (bucket_id = 'produtos' and public.is_admin())
  with check (bucket_id = 'produtos' and public.is_admin());

drop policy if exists "Admins delete product images" on storage.objects;
create policy "Admins delete product images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'produtos' and public.is_admin());

-- 5. Libera o administrador mais recente
--    Crie o usuário em Authentication > Users ANTES de rodar este script.
insert into public.admins (user_id)
select id from auth.users order by created_at desc limit 1
on conflict (user_id) do nothing;

-- 6. Conferência (o resultado aparece embaixo)
select
  (select count(*) from public.categories) as categorias,
  (select count(*) from public.settings) as configuracoes,
  (select count(*) from public.admins) as administradores,
  (
    select string_agg(u.email, ', ')
    from public.admins a
    join auth.users u on u.id = a.user_id
  ) as emails_admin;
