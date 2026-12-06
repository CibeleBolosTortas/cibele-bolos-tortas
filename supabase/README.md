# Configuração do Supabase — Cibele Bolos & Tortas

Projeto: `jbawivqkardldzjdwxbt`
Site: `Site/index.html`
Painel: `Site/admin/index.html`

## 1. Criar as tabelas

Entre em <https://supabase.com/dashboard/project/jbawivqkardldzjdwxbt/sql/new>,
abra `supabase/schema.sql`, copie **tudo** e cole no SQL Editor. Clique no fim
do texto (para não ficar nada selecionado) e clique em **Run**. Se houver
seleção, o Supabase executa só o trecho selecionado.

Isso cria: administradores, categorias, produtos, configurações, políticas de
segurança (RLS) e o bucket `produtos` para as fotos.

Se precisar corrigir dados/políticas depois, rode `supabase/fix.sql`.

## 2. Criar o usuário administrador

1. Vá em **Authentication → Users → Add user → Create new user**.
2. Informe seu e-mail e uma senha forte.
3. Marque **Auto Confirm User** e salve.
4. Volte ao **SQL Editor** e rode (trocando o e-mail):

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'seu-email@exemplo.com'
on conflict (user_id) do nothing;
```

Sem esse passo o login funciona, mas o painel bloqueia o acesso.

## 3. Testar

1. Abra `Site/admin/index.html`.
2. Entre com o e-mail e a senha cadastrados.
3. Crie um produto com foto e marque **Publicado no site**.
4. Abra `Site/index.html`: o cardápio vem do banco; se o banco estiver fora,
   os cards estáticos continuam aparecendo.

## Segurança

- A chave no site é a **publishable key** (`sb_publishable_...`). Ela é pública
  e só permite o que as políticas de RLS autorizarem.
- Nunca coloque no site a **secret key** (`sb_secret_...`), a senha do banco ou
  a `service_role key`.
- O painel tem `noindex, nofollow` e exige login + registro na tabela `admins`.
- O cadastro público de usuários deve ficar desativado em
  **Authentication → Providers → Email** (desmarque *Enable sign ups*), para
  ninguém criar conta sozinho.

## Plano free

Projetos do plano free pausam após cerca de 7 dias sem atividade. O cardápio
estático de fallback evita que o site fique vazio, mas para produção o ideal é
o plano Pro ou manter atividade no projeto.
