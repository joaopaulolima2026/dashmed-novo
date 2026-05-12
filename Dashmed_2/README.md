# Dashmed

Plataforma tipo dashboard (multi-tenant por workspace) — Vite, React 19, TypeScript, Tailwind v4, Supabase (Auth + Postgres + Storage), React Router v7 e Zustand.

## Desenvolvimento local

```bash
cp .env.example .env
npm install
npm run dev
```

Preenche `.env` com as chaves do projeto Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).

## Base de dados

Aplica as migrações em `supabase/migrations/` no painel Supabase ou via CLI ligada ao projeto.

## GitHub

Repositório planejado: [helloWfox/Dashmed_2](https://github.com/helloWfox/Dashmed_2).

Após `git init` e o primeiro commit:

```bash
git remote add origin https://github.com/helloWfox/Dashmed_2.git
git branch -M main
git push -u origin main
```

(Cria o repositório vazio no GitHub antes, se ainda não existir.)

## Lovable

No Lovable: importar o repositório GitHub e definir as mesmas variáveis de ambiente do front (`VITE_*`) que usas no `.env` local.

## Scripts

| Comando       | Descrição        |
| ------------- | ---------------- |
| `npm run dev` | Servidor de dev  |
| `npm run build` | Build produção |
| `npm run lint`  | ESLint         |
