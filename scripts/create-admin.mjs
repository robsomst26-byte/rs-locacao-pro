/**
 * Cria usuário admin@gmail.com / admin no Supabase Auth e libera em allowed_uids.
 *
 * Uso (na raiz do projeto):
 *   set SUPABASE_URL=https://xxx.supabase.co
 *   set SUPABASE_SERVICE_ROLE_KEY=eyJ...
 *   node scripts/create-admin.mjs
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_EMAIL || 'admin@gmail.com';
const password = process.env.ADMIN_PASSWORD || 'admin';

if (!url || !serviceKey) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const { data: created, error: createErr } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true
});

let userId = created?.user?.id;

if (createErr) {
  if (!String(createErr.message).toLowerCase().includes('already')) {
    console.error('Erro ao criar usuário:', createErr.message);
    process.exit(1);
  }
  const { data: list } = await admin.auth.admin.listUsers();
  const found = list?.users?.find((u) => u.email === email);
  if (!found) {
    console.error('Usuário já existe mas não foi encontrado na listagem.');
    process.exit(1);
  }
  userId = found.id;
  await admin.auth.admin.updateUserById(userId, { password, email_confirm: true });
  console.log('Usuário existente — senha atualizada.');
} else {
  console.log('Usuário criado:', email);
}

const { error: allowErr } = await admin.from('allowed_uids').upsert({ user_id: userId });
if (allowErr) {
  console.error('Erro ao inserir allowed_uids (rode as migrations antes):', allowErr.message);
  process.exit(1);
}

console.log('OK — admin liberado em allowed_uids:', userId);
