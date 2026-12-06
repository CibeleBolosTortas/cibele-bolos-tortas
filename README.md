# Cibele Bolos & Tortas

Site estático (HTML, CSS e JavaScript) com cardápio dinâmico e painel
administrativo usando Supabase.

## Estrutura

- `Site/` — site publicado no GitHub Pages
- `supabase/` — SQL do banco e instruções de configuração
- `Referencias/` — imagem original do logo/Belinha

## Rodar localmente

Abra `Site/index.html` no navegador ou use um servidor estático.

## Publicação

O workflow `.github/workflows/pages.yml` publica a pasta `Site/` no GitHub Pages
a cada push na branch `main`.

Depois do primeiro push, confira em **Settings → Pages** se a origem está como
**GitHub Actions**. O endereço fica no formato:

`https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`

## Painel administrativo

`/admin/` — login com e-mail e senha do Supabase Auth. O acesso é controlado
pela tabela `admins` e pelas políticas de RLS do banco.

## Segurança

A chave presente no site é a **publishable key**, feita para uso público.
Nunca coloque no repositório a **secret key** (`sb_secret_...`), a
`service_role` ou a senha do banco.
