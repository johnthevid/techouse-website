/** Staff account management: display names, roles (system_admin vs staff) and invitations.
 *
 * Only `system_admin` accounts can view, invite, rename other accounts, or remove staff accounts.
 * Gracefully handles databases where migration 0012.sql has not been applied yet.
 */
import {
  audit,
  body,
  csrf,
  fail,
  hash,
  json,
  query,
  random,
  rate,
  session,
  verifyPassword,
} from './auth.mjs';
import { validMailAddress } from './mail.mjs';

/** Actions only a system administrator may do. Set one to false to let staff do it too. */
export const ADMIN_ONLY = { companySettings: true, deleteInquiries: true };
const VALID_ROLES = ['system_admin', 'staff'];
const INVITE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours for staff setup links created in Back Office
const isMissingTable = (error) => /no such table/i.test(String(error?.message));

export function cleanAccountName(value, fallback = '') {
  const trimmed = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return fallback;
  if (trimmed.length > 40 || /[\0-\x1f<>]/.test(trimmed))
    fail(400, 'Enter a display name of 1–40 characters.');
  return trimmed;
}

/** Resolves { email, name, role } for an admin user, auto-promoting the existing admin if no system_admin exists yet. */
export async function getUserProfile(env, email) {
  const normalized = String(email || '').trim().toLowerCase();
  try {
    const existing = await query(
      env,
      'SELECT email, name, role FROM user_profiles WHERE email=?',
      normalized,
    ).first();
    if (existing) {
      return {
        email: normalized,
        name: existing.name || (existing.role === 'system_admin' ? 'Dex' : 'Techouse'),
        role: existing.role,
      };
    }
    // No profile row yet: if there is no system_admin at all, promote only the first account ever
    // created (the owner, as the account list shows it). Any other account without a profile is
    // staff, so whoever happens to sign in first cannot claim system administrator.
    const sysCount = await query(
      env,
      "SELECT count(*) AS n FROM user_profiles WHERE role='system_admin'",
    ).first();
    const owner = sysCount?.n
      ? null
      : await query(env, 'SELECT email FROM users ORDER BY rowid ASC LIMIT 1').first();
    const role = !sysCount?.n && owner?.email === normalized ? 'system_admin' : 'staff';
    const name = role === 'system_admin' ? 'Dex' : 'Techouse';
    await query(
      env,
      'INSERT OR IGNORE INTO user_profiles(email,name,role,created_at) VALUES(?,?,?,?)',
      normalized,
      name,
      role,
      Date.now(),
    ).run();
    return { email: normalized, name, role };
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    // Before migration 0012 is applied, treat the sole existing admin as system_admin ("Dex").
    return { email: normalized, name: 'Dex', role: 'system_admin' };
  }
}

/** Copies name & role from invitation_profiles into user_profiles when an invited user finishes /api/auth/setup. */
export async function applyInvitationProfile(env, tokenDigest, email) {
  const normalized = String(email || '').trim().toLowerCase();
  try {
    const invite = await query(
      env,
      'SELECT name, role FROM invitation_profiles WHERE token=? OR email=?',
      tokenDigest,
      normalized,
    ).first();
    const role = invite && VALID_ROLES.includes(invite.role) ? invite.role : 'staff';
    const name = invite?.name || (role === 'system_admin' ? 'Dex' : 'Techouse');
    await query(
      env,
      'INSERT OR REPLACE INTO user_profiles(email,name,role,created_at) VALUES(?,?,?,?)',
      normalized,
      name,
      role,
      Date.now(),
    ).run();
    await query(
      env,
      'DELETE FROM invitation_profiles WHERE token=? OR email=?',
      tokenDigest,
      normalized,
    ).run();
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }
}

export async function requireSystemAdmin(
  request,
  env,
  message = 'Only a system administrator can manage staff accounts.',
) {
  const active = await session(request, env, 'admin');
  const profile = await getUserProfile(env, active.email);
  if (profile.role !== 'system_admin')
    fail(403, message);
  return { active, profile };
}

async function confirmAdminPassword(env, email, password) {
  const user = await query(env, 'SELECT password FROM users WHERE email=?', email).first();
  if (
    !user ||
    typeof password !== 'string' ||
    password.length > 256 ||
    !(await verifyPassword(password, user.password))
  )
    fail(401, 'Current password is not correct.');
}

/** Handles /api/admin/accounts* endpoints. Returns Response or null if path does not match. */
export async function accountsRoute(request, env, path) {
  if (!path.startsWith('/api/admin/accounts')) return null;

  // GET /api/admin/accounts — list accounts & pending invites (system_admin only)
  if (path === '/api/admin/accounts' && request.method === 'GET') {
    const { active } = await requireSystemAdmin(request, env);
    let profilesReady = true;
    const users = (await query(env, 'SELECT email, mfa FROM users ORDER BY rowid ASC').all())?.results || [];
    let profileMap = new Map();
    let inviteProfiles = new Map();
    try {
      const pRows = (await query(env, 'SELECT email, name, role, created_at FROM user_profiles').all())?.results || [];
      profileMap = new Map(pRows.map((r) => [r.email, r]));
      const ipRows =
        (await query(env, 'SELECT email, name, role, created_at FROM invitation_profiles').all())?.results || [];
      inviteProfiles = new Map(ipRows.map((r) => [r.email, r]));
    } catch (error) {
      if (!isMissingTable(error)) throw error;
      profilesReady = false;
    }

    const accounts = users.map((u, idx) => {
      const p = profileMap.get(u.email);
      const role = p?.role || (idx === 0 ? 'system_admin' : 'staff');
      const name = p?.name || (role === 'system_admin' ? 'Dex' : 'Techouse');
      return {
        email: u.email,
        name,
        role,
        mfaEnrolled: Boolean(u.mfa),
        isSelf: u.email === active.email,
      };
    });

    const now = Date.now();
    const rawInvites =
      (await query(env, 'SELECT email, expires FROM invitations WHERE expires>? ORDER BY expires DESC', now).all())
        ?.results || [];
    const invitations = rawInvites.map((inv) => {
      const ip = inviteProfiles.get(inv.email);
      return {
        email: inv.email,
        name: ip?.name || 'Techouse',
        role: ip?.role || 'staff',
        expires: inv.expires,
      };
    });

    return json({ accounts, invitations, profilesReady });
  }

  // POST /api/admin/accounts/invite — register/invite a new staff or system_admin account
  if (path === '/api/admin/accounts/invite' && request.method === 'POST') {
    const { active } = await requireSystemAdmin(request, env);
    csrf(request, active);
    await rate(env, 'account-invite:' + active.email, 15);
    const input = await body(request);
    await confirmAdminPassword(env, active.email, input.password);

    const email = String(input.email || '').trim().toLowerCase();
    if (!validMailAddress(email) || !/^[a-z0-9._+%-]+@[a-z0-9.-]+$/i.test(email))
      fail(400, 'Enter a valid email address for the new account.');
    const role = VALID_ROLES.includes(input.role) ? input.role : 'staff';
    const name = cleanAccountName(input.name, role === 'system_admin' ? 'Dex' : 'Techouse');

    const existing = await query(env, 'SELECT email FROM users WHERE email=?', email).first();
    if (existing) fail(409, 'An account with that email already exists.');

    const token = random(32);
    const digest = await hash(token);
    const expires = Date.now() + INVITE_TTL_MS;

    await query(
      env,
      'INSERT INTO invitations(token,email,expires) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET token=excluded.token, expires=excluded.expires',
      digest,
      email,
      expires,
    ).run();

    try {
      await query(
        env,
        'INSERT INTO invitation_profiles(token,email,name,role,created_by,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET token=excluded.token, name=excluded.name, role=excluded.role, created_by=excluded.created_by, created_at=excluded.created_at',
        digest,
        email,
        name,
        role,
        active.email,
        Date.now(),
      ).run();
    } catch (error) {
      if (!isMissingTable(error)) throw error;
    }

    const baseOrigin = env.OFFICE_ORIGIN || env.APP_ORIGIN;
    const setupUrl = `${baseOrigin}/admin#setup=${token}`;
    await audit(env, active.email, `account_invited:${email}:${role}`);
    return json({ email, name, role, expires, setupUrl }, 201);
  }

  // PATCH /api/admin/accounts/profile — update display name (system_admin can rename any account; staff can rename self)
  if (path === '/api/admin/accounts/profile' && request.method === 'PATCH') {
    const active = await session(request, env, 'admin');
    csrf(request, active);
    await rate(env, 'account-rename:' + active.email, 30);
    const actor = await getUserProfile(env, active.email);
    const input = await body(request);
    const targetEmail = String(input.email || active.email).trim().toLowerCase();
    if (targetEmail !== active.email && actor.role !== 'system_admin')
      fail(403, 'Only a system administrator can rename other accounts.');
    const userExists = await query(env, 'SELECT email FROM users WHERE email=?', targetEmail).first();
    if (!userExists) fail(404, 'Account not found.');
    const name = cleanAccountName(input.name);
    if (!name) fail(400, 'Enter a display name.');
    const targetProfile = await getUserProfile(env, targetEmail);
    try {
      await query(
        env,
        'INSERT INTO user_profiles(email,name,role,created_at) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name',
        targetEmail,
        name,
        targetProfile.role,
        Date.now(),
      ).run();
    } catch (error) {
      if (isMissingTable(error))
        fail(503, 'Apply database migration 0012.sql to save account display names.');
      throw error;
    }
    await audit(env, active.email, `account_renamed:${targetEmail}`);
    return json({ email: targetEmail, name, role: targetProfile.role });
  }

  // DELETE /api/admin/accounts/invite — revoke a pending invitation (system_admin only)
  if (path === '/api/admin/accounts/invite' && request.method === 'DELETE') {
    const { active } = await requireSystemAdmin(request, env);
    csrf(request, active);
    await rate(env, 'account-invite-revoke:' + active.email, 30);
    const input = await body(request);
    const email = String(input.email || '').trim().toLowerCase();
    if (!email) fail(400, 'Specify the invitation email to revoke.');
    await query(env, 'DELETE FROM invitations WHERE email=?', email).run();
    try {
      await query(env, 'DELETE FROM invitation_profiles WHERE email=?', email).run();
    } catch (error) {
      if (!isMissingTable(error)) throw error;
    }
    await audit(env, active.email, `invite_revoked:${email}`);
    return json({ ok: true });
  }

  // DELETE /api/admin/accounts — remove another account (system_admin only; cannot remove self)
  if (path === '/api/admin/accounts' && request.method === 'DELETE') {
    const { active } = await requireSystemAdmin(request, env);
    csrf(request, active);
    await rate(env, 'account-remove:' + active.email, 10);
    const input = await body(request);
    await confirmAdminPassword(env, active.email, input.password);
    const targetEmail = String(input.email || '').trim().toLowerCase();
    if (!targetEmail) fail(400, 'Specify the account email to remove.');
    if (targetEmail === active.email) fail(400, 'You cannot remove your own active account.');

    const target = await query(env, 'SELECT email FROM users WHERE email=?', targetEmail).first();
    if (!target) fail(404, 'Account not found.');

    await query(env, 'DELETE FROM sessions WHERE email=?', targetEmail).run();
    await query(env, 'DELETE FROM password_resets WHERE email=?', targetEmail).run();
    await query(env, 'DELETE FROM invitations WHERE email=?', targetEmail).run();
    try {
      await query(env, 'DELETE FROM user_profiles WHERE email=?', targetEmail).run();
    } catch (error) {
      if (!isMissingTable(error)) throw error;
    }
    await query(env, 'DELETE FROM users WHERE email=?', targetEmail).run();
    await audit(env, active.email, `account_removed:${targetEmail}`);
    return json({ ok: true });
  }

  fail(405, 'Method not allowed.');
}
