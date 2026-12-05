import { createClient } from '@supabase/supabase-js';
import { defaultResetPassword, studentAuthEmail, usernameEmail } from '../../src/lib/accountIdentity.js';

const roles = ['chapter_representative', 'teacher'];
const permissions = ['publish_announcements', 'manage_announcements'];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function account(user) {
  const metadata = user.app_metadata;
  return {
    id: user.id,
    username: metadata.enghub_username ?? '',
    name: metadata.enghub_name,
    role: metadata.enghub_role,
    stage: metadata.enghub_stage,
    permissions: metadata.enghub_permissions ?? [],
  };
}

export async function onRequest({ request, env }) {
  const reply = (body, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return reply({ error: 'Account service unavailable.' }, 503);

  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply({ error: 'Sign-in required.' }, 401);
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: caller, error: authError } = await client.auth.getUser(token);
  if (authError || !caller.user) return reply({ error: 'Sign-in required.' }, 401);
  const callerMetadata = caller.user.app_metadata;
  const payload = request.method === 'POST' ? await request.json().catch(() => null) : null;

  if (payload?.action === 'replaceTemporaryPassword') {
    const { password } = payload;
    if (!roles.includes(callerMetadata.enghub_role) || callerMetadata.enghub_temporary_password !== true) {
      return reply({ error: 'Access denied.' }, 403);
    }
    if (!validPassword(password)) return reply({ error: 'Invalid password.' }, 400);
    const { error } = await client.auth.admin.updateUserById(caller.user.id, {
      password, app_metadata: { enghub_temporary_password: false },
    });
    return error ? reply({ error: 'Could not change password.' }, 400) : reply({ ok: true });
  }
  if (callerMetadata.enghub_role !== 'admin') return reply({ error: 'Access denied.' }, 403);

  if (request.method === 'GET') {
    const accounts = [];
    for (let page = 1; ; page += 1) {
      const { data, error } = await client.auth.admin.listUsers({ page, perPage: 100 });
      if (error) return reply({ error: 'Could not load accounts.' }, 502);
      accounts.push(...data.users.filter((user) => roles.includes(user.app_metadata.enghub_role)).map(account));
      if (!data.nextPage || data.users.length === 0) break;
    }
    return reply(accounts);
  }
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);

  const { action, id, username, name, role, stage, grants, password } = payload ?? {};
  if (action === 'studentPassword') {
    if (password !== undefined && !validPassword(password)) return reply({ error: 'Invalid password.' }, 400);
    const nextPassword = password ?? defaultResetPassword;
    for (let page = 1; ; page += 1) {
      const { data, error } = await client.auth.admin.listUsers({ page, perPage: 100 });
      if (error) return reply({ error: 'Could not look up the ordinary user account.' }, 502);
      const existing = data.users.find((user) => user.email === studentAuthEmail);
      if (existing) {
        if (existing.app_metadata.enghub_role !== 'student') return reply({ error: 'The ordinary user alias is in use.' }, 409);
        const result = await client.auth.admin.updateUserById(existing.id, { password: nextPassword });
        return result.error ? reply({ error: 'Could not set the password.' }, 400) : reply({ ok: true });
      }
      if (!data.nextPage || !data.users.length) break;
    }
    const { error } = await client.auth.admin.createUser({
      email: studentAuthEmail, email_confirm: true, password: nextPassword,
      app_metadata: { enghub_role: 'student' },
    });
    return error ? reply({ error: 'Could not create the ordinary user account.' }, 400) : reply({ ok: true });
  }

  if (action === 'resetStaffPassword') {
    if (typeof id !== 'string' || !uuid.test(id)) return reply({ error: 'Invalid account.' }, 400);
    const { data, error } = await client.auth.admin.getUserById(id);
    if (error || !data.user || !roles.includes(data.user.app_metadata.enghub_role)) {
      return reply({ error: 'Staff account unavailable.' }, 404);
    }
    const result = await client.auth.admin.updateUserById(id, {
      password: defaultResetPassword, app_metadata: { enghub_temporary_password: true },
    });
    return result.error ? reply({ error: 'Could not reset password.' }, 400) : reply({ ok: true });
  }

  const email = typeof username === 'string' ? usernameEmail(username) : null;
  if ((id !== undefined && (typeof id !== 'string' || !uuid.test(id))) ||
      !email ||
      typeof name !== 'string' || !name.trim() || name.length > 120 ||
      !roles.includes(role) || !Number.isInteger(stage) || stage < 1 || stage > 6 ||
      !Array.isArray(grants) || grants.some((grant) => !permissions.includes(grant)) ||
      ((!id || password !== undefined) && !validPassword(password))) {
    return reply({ error: 'Invalid account details.' }, 400);
  }

  const attributes = {
    email,
    email_confirm: true,
    ...(password !== undefined ? { password } : {}),
    app_metadata: {
      enghub_name: name.trim(), enghub_role: role, enghub_stage: stage,
      enghub_username: username.trim().toLowerCase(),
      enghub_permissions: [...new Set(grants)],
      ...(password !== undefined ? { enghub_temporary_password: false } : {}),
    },
  };
  if (id) {
    const { data, error } = await client.auth.admin.getUserById(id);
    if (error || !data.user || !roles.includes(data.user.app_metadata.enghub_role)) {
      return reply({ error: 'Staff account unavailable.' }, 404);
    }
  }
  const { data, error } = id
    ? await client.auth.admin.updateUserById(id, attributes)
    : await client.auth.admin.createUser(attributes);
  if (error || !data.user) return reply({ error: 'Could not save account. Check the account details and username.' }, 400);
  return reply(account(data.user));
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 12 && new TextEncoder().encode(password).length <= 72;
}
