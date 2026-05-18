# RS Locação Pro (Supabase)

Sistema de locação de equipamentos — frontend React/Vite com **Supabase** (Auth, Postgres, Storage).

## Pré-requisitos

- Node.js 20+
- Conta no [Supabase](https://supabase.com)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (opcional, para migrations locais)
- Git (para GitHub)

## 1. Banco de dados no Supabase

1. Crie um projeto em [supabase.com/dashboard](https://supabase.com/dashboard).
2. Em **SQL Editor**, execute os arquivos em ordem:
   - `supabase/migrations/20260517000000_initial_schema.sql`
   - `supabase/migrations/20260517000001_rpc_transactions.sql`

   Ou, com CLI vinculada ao projeto:

   ```bash
   supabase link --project-ref SEU_PROJECT_REF
   supabase db push
   ```

3. Em **Authentication → Providers**, habilite **Email** (senha).

## 2. Variáveis de ambiente

Copie `web/.env.example` para `web/.env` e preencha:

- `VITE_SUPABASE_URL` — URL do projeto (Settings → API)
- `VITE_SUPABASE_ANON_KEY` — chave `anon` public

## 3. Usuário admin de teste

**Opção A — Dashboard:** Authentication → Users → Add user → `admin@gmail.com` / `admin`  
(O trigger SQL libera automaticamente `admin@gmail.com` em `allowed_uids`.)

**Opção B — Script:**

```bash
cd web && npm install
cd ..
set SUPABASE_URL=https://xxx.supabase.co
set SUPABASE_SERVICE_ROLE_KEY=eyJ...service_role...
node scripts/create-admin.mjs
```

## 4. Rodar o app

```bash
cd web
npm install
npm run dev
```

Acesse http://localhost:5173 e entre com `admin@gmail.com` / `admin`.

## 5. GitHub

```bash
git init
git add .
git commit -m "Migração Firebase → Supabase"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/rs-locacao-pro.git
git push -u origin main
```

Configure no GitHub (ou Netlify/Vercel) as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

## Estrutura

| Antes (Firebase)        | Agora (Supabase)      |
|-----------------------|------------------------|
| Firestore `users/{uid}` | Tabelas com `user_id` |
| Firebase Auth Google  | Email/senha            |
| Firebase Storage      | Bucket `user-uploads` |
| `allowedUids`         | Tabela `allowed_uids`  |

## Segurança

- Nunca commite `web/.env` nem a `service_role` key.
- A `anon` key é pública; o acesso aos dados é controlado por **RLS**.
