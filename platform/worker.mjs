import { Buffer } from 'node:buffer';
/** Cloudflare Worker: all publishing requires password + TOTP, an opaque session and CSRF.
 * Never place encryption keys, passwords, or MFA secrets in public assets or browser storage.
 */
import { calendarView } from './calendar-view.mjs';
import { isPageLike, isPublicPath, pageHtml, robotsTxt, sitemapXml } from './public-pages.mjs';
import { healthRoute } from './health.mjs';
import { insightsRoute, pruneInsights } from './insights.mjs';
import { servePinTile } from './pin-tiles.mjs';
import { encryptMailKey, mailConnection, mailProviders, mailSettings, sendMail, sendInquiryDigest, validMailAddress } from './mail.mjs';
import {
  inquiryEmailReadiness,
  inquiryEmailRequired,
  inquiryEmailRoute,
  inquiryEmailSettings,
} from './inquiry-email.mjs';
import {
  PUBLIC_BODY_LIMIT,
  UNLOCK_SECONDS,
  audit,
  authenticatorChallenge,
  base32,
  body,
  cookie,
  csrf,
  equal,
  fail,
  hash,
  issue,
  json,
  knownDevice,
  network,
  origin,
  passwordHash,
  query,
  random,
  rate,
  rememberDevice,
  seal,
  session,
  totp,
  unlockSignature,
  unlocked,
  verifyPassword,
} from './auth.mjs';
import {
  MEDIA_LIMIT,
  pruneMedia,
  serveMedia,
  storeMedia,
  uploadMediaRoute,
} from './media.mjs';
import {
  SENSITIVE_SETTINGS,
  bookingUrl,
  getContent,
  saveContent,
  sensitiveChanged,
  validateContent,
} from './cms-store.mjs';
import { publicContent } from './public-content.mjs';
import {
  ADMIN_ONLY,
  accountsRoute,
  applyInvitationProfile,
  getUserProfile,
  requireSystemAdmin,
} from './accounts.mjs';

const emailSettingsRole = 'Only a system administrator can change email settings.';
const companySettingsRole =
  'Only a system administrator can change contact details, the booking page and map keys.';

/** The permission check below compares with this version, so no other version may be saved. */
function requireCurrentVersion(given, version) {
  if (Number(given) !== Number(version)) fail(409, 'Content changed elsewhere. Reload before saving.');
}

/** Changes to company settings need the right role and a recent password confirmation. */
async function allowSettingsChange(request, env, active) {
  if (ADMIN_ONLY.companySettings) await requireSystemAdmin(request, env, companySettingsRole);
  if (!(await unlocked(request, env, active)))
    fail(403, 'Confirm your password to change company settings, then save again.');
}

export {
  MEDIA_LIMIT,
  SENSITIVE_SETTINGS,
  base32,
  bookingUrl,
  equal,
  passwordHash,
  sensitiveChanged,
  storeMedia,
  totp,
  validateContent,
};
async function notifyAccount(env, context, email, subject, message) {
  const delivery = (async () => {
    const settings = await mailSettings(env, query);
    if (settings?.connection.fingerprint)
      await sendMail(settings.connection, email, subject, message);
  })().catch(() => console.error('Techouse account notification failed.'));
  if (context?.waitUntil) context.waitUntil(delivery);
  else await delivery;
}

async function route(request, env, context) {
  const url = new URL(request.url),
    path = url.pathname;
  if (!env.AUTH_KEY || !/^[a-f0-9]{64}$/.test(env.AUTH_KEY))
    fail(503, 'Server security configuration is incomplete.');
  const read = ['GET', 'HEAD'].includes(request.method);
  const staffApi = /^\/api\/(?:admin|auth)(?:\/|$)/.test(path);
  const signInPage = ['/admin', '/admin/', '/admin.html'].includes(path);
  const onOffice = env.OFFICE_ORIGIN === url.origin;
  if (env.OFFICE_ORIGIN && !onOffice) {
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(path);
    } catch {
      fail(400, 'Invalid URL.');
    }
    if (/^\/(?:admin|office|staff)(?:\.html)?(?:\/|$)|^\/api\/(?:admin|auth)(?:\/|$)/i.test(decodedPath))
      return json({ error: 'Not found.' }, 404, { 'Cache-Control': 'no-store' });
  }
  const officialOrigin = 'https://techouseph.com';
  const officialSite = env.APP_ORIGIN === officialOrigin;
  const onOfficialSite = officialSite && url.origin === officialOrigin;
  if (officialSite && read && url.hostname === 'www.techouseph.com') {
    const canonical = new URL(officialOrigin);
    canonical.pathname = path === '/index.html' ? '/' : path;
    canonical.search = url.search;
    return Response.redirect(canonical, 301);
  }
  if (onOfficialSite && read && path === '/robots.txt') {
    return new Response(request.method === 'HEAD' ? null : robotsTxt(officialOrigin), {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (onOfficialSite && read && path === '/sitemap.xml') {
    const { content } = await getContent(env, true);
    return new Response(request.method === 'HEAD' ? null : sitemapXml(officialOrigin, content), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }
  if (onOffice && read && (path === '/' || path === '/index.html'))
    return Response.redirect(new URL('/admin', url), 302);
  if (request.method === 'OPTIONS') return new Response(null, { status: 405 });
  if (read && path.startsWith('/media/')) return serveMedia(env, path, request.method);
  if (read && path.startsWith('/pin-tile/')) return servePinTile(env, request, path);
  if (path.startsWith('/api/') && !read)
    origin(request, staffApi ? env.OFFICE_ORIGIN || env.APP_ORIGIN : env.APP_ORIGIN);
  if (onOffice && path.startsWith('/api/') && !staffApi) fail(404, 'Not found.');
  if (read && path === '/api/health') return healthRoute(request, env);
  if (
    request.method === 'POST' &&
    ['/api/inquiry/otp/send', '/api/inquiry/otp/verify'].includes(path)
  )
    return inquiryEmailRoute(request, env, path.split('/').at(-1), {
      query,
      rate,
      body: (req) => body(req, PUBLIC_BODY_LIMIT),
      fail,
      json,
    });
  if (path === '/api/bootstrap.js' && request.method === 'GET') {
    const { content, otp } = await publicContent(env, context);
    return new Response(
      `window.TechouseBoot=${JSON.stringify(content).replace(/</g, '\\u003c')};window.TechouseInquiryOtp=${otp};window.TechouseOfficeSeparate=${Boolean(env.OFFICE_ORIGIN)};`,
      { headers: { 'Content-Type': 'application/javascript' } },
    );
  }
  if (path === '/api/auth/setup' && request.method === 'POST') {
    await rate(env, 'setup:' + network(request), 10);
    const input = await body(request, PUBLIC_BODY_LIMIT);
    if (
      typeof input.token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(input.token) ||
      typeof input.password !== 'string' ||
      input.password.length < 16 ||
      input.password.length > 256
    )
      fail(400, 'Use the one-time setup link and a password of 16–256 characters.');
    const digest = await hash(input.token);
    const invite = await query(
      env,
      'SELECT email FROM invitations WHERE token=? AND expires>?',
      digest,
      Date.now(),
    ).first();
    if (!invite) fail(403, 'Setup link is invalid or expired.');
    const result = await query(
      env,
      'INSERT OR IGNORE INTO users(email,password) SELECT email,? FROM invitations WHERE token=? AND expires>?',
      await passwordHash(input.password),
      digest,
      Date.now(),
    ).run();
    if (!result.meta.changes) fail(409, 'This account has already been created.');
    await applyInvitationProfile(env, digest, invite.email);
    await query(env, 'DELETE FROM invitations WHERE token=?', digest).run();
    await audit(env, invite.email, 'account_provisioned');
    return json({ email: invite.email });
  }
  if (path === '/api/auth/forgot-password' && request.method === 'POST') {
    await rate(env, 'password-reset-ip:' + network(request), 12, 3600);
    const input = await body(request, PUBLIC_BODY_LIMIT);
    const email =
      typeof input.email === 'string' ? input.email.trim().toLowerCase().slice(0, 254) : '';
    try {
      await rate(env, 'password-reset-email:' + email, 3, 3600);
    } catch (error) {
      if (error.status !== 429) throw error;
      return json({ ok: true });
    }
    const reset = async () => {
      const user = await query(
        env,
        'SELECT email FROM users WHERE email=? AND mfa IS NOT NULL',
        email,
      ).first();
      const settings = await mailSettings(env, query);
      if (!user || !settings?.connection.fingerprint) return;
      const token = random();
      const digest = await hash(token);
      const now = Date.now();
      const inserted = await query(
        env,
        'INSERT INTO password_resets(email,token,expires) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET token=excluded.token,expires=excluded.expires WHERE expires<=? RETURNING email',
        email,
        digest,
        now + 30 * 60000,
        now,
      ).first();
      if (!inserted) return;
      try {
        await sendMail(
          settings.connection,
          email,
          'Reset your Techouse password',
          `This link expires in 30 minutes. You will still need your authenticator to sign in. If you did not request a reset, ignore this email.\n${new URL('/admin#reset=' + token, env.OFFICE_ORIGIN || env.APP_ORIGIN)}`,
        );
      } catch (error) {
        await query(env, 'DELETE FROM password_resets WHERE token=?', digest).run();
        throw error;
      }
    };
    const delivery = reset().catch(() => console.error('Techouse password reset email failed.'));
    if (context?.waitUntil) context.waitUntil(delivery);
    else await delivery;
    return json({ ok: true });
  }
  if (path === '/api/auth/reset-password' && request.method === 'POST') {
    await rate(env, 'password-reset-submit:' + network(request), 12, 3600);
    const input = await body(request, PUBLIC_BODY_LIMIT);
    if (
      typeof input.token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(input.token) ||
      typeof input.password !== 'string' ||
      input.password.length < 16 ||
      input.password.length > 256
    )
      fail(400, 'Use a valid reset link and a password of 16 to 256 characters.');
    const digest = await hash(input.token);
    const record = await query(
      env,
      'SELECT email FROM password_resets WHERE token=? AND expires>?',
      digest,
      Date.now(),
    ).first();
    if (!record) fail(400, 'This reset link is invalid or expired.');
    // The database trigger consumes the link and revokes sessions in the same update.
    const updated = await query(
      env,
      'UPDATE users SET password=? WHERE email=? AND mfa IS NOT NULL AND EXISTS (SELECT 1 FROM password_resets WHERE email=users.email AND token=? AND expires>?)',
      await passwordHash(input.password),
      record.email,
      digest,
      Date.now(),
    ).run();
    if (!updated.meta.changes) fail(400, 'This reset link is invalid or expired.');
    await audit(env, record.email, 'password_reset');
    await notifyAccount(
      env,
      context,
      record.email,
      'Your Techouse password was reset',
      'Your password was reset and existing sessions were signed out. Contact your Techouse administrator if this was unexpected.',
    );
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(env, '', 0) });
  }
  if (path === '/api/admin/inquiry-verification') {
    const { active } = await requireSystemAdmin(request, env, emailSettingsRole);
    const settings = await inquiryEmailSettings(env, query);
    if (request.method === 'GET') {
      const blockedReason = !settings.available
        ? 'Apply the inquiry verification settings migration before changing this setting.'
        : await inquiryEmailReadiness(env, query);
      return json({ ...settings, blockedReason });
    }
    if (request.method !== 'PUT') fail(405, 'Method not allowed.');
    csrf(request, active);
    if (!settings.available) fail(409, 'Apply the inquiry verification settings migration first.');
    await rate(env, 'inquiry-verification-settings:' + active.email, 5);
    const { required, password } = await body(request);
    if (typeof required !== 'boolean') fail(400, 'Choose whether to require email verification.');
    const user = await query(env, 'SELECT password FROM users WHERE email=?', active.email).first();
    if (
      typeof password !== 'string' ||
      password.length > 256 ||
      !(await verifyPassword(password, user.password))
    )
      fail(403, 'Confirm your current password.');
    if (required) {
      const blockedReason = await inquiryEmailReadiness(env, query);
      if (blockedReason) fail(409, blockedReason);
    }
    await query(
      env,
      'INSERT INTO inquiry_email_settings(id,required) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET required=excluded.required',
      Number(required),
    ).run();
    await audit(env, active.email, required ? 'inquiry_otp_enabled' : 'inquiry_otp_disabled');
    return json({ required });
  }
  const isBugReport = path === '/api/admin/bug-report' || path === '/api/admin/bug-report/update';
  let bugReportActor;
  if (isBugReport) {
    bugReportActor = await session(request, env, 'admin');
    if (request.method === 'POST') csrf(request, bugReportActor);
    const { count } = await query(
      env,
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name IN ('bug_reports','bug_report_updates')",
    ).first();
    if (count !== 2) fail(503, 'Bug reports are unavailable until the database setup is complete.');
  }
  const bugReportRecipient = () => env.BUG_REPORT_TO?.trim() || 'dex@dexite.dev';
  if (path === '/api/admin/bug-report' && request.method === 'GET') {
    const reference = url.searchParams.get('reference');
    if (reference) {
      const report = await query(
        env,
        `SELECT id, reference, reporter, title, page, steps, expected, actual, attachment_name, sent_at
         FROM bug_reports WHERE reference=? AND sent_at IS NOT NULL`,
        reference,
      ).first();
      if (!report) fail(404, 'Bug report not found.');
      const { results: updates } = await query(
        env,
        'SELECT author, status, note, created_at FROM bug_report_updates WHERE report_id=? ORDER BY id DESC LIMIT 100',
        report.id,
      ).all();
      return json({ report, updates });
    }
    const cursor = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(cursor) || cursor < 1) fail(400, 'Invalid report list cursor.');
    const { results } = await query(
      env,
      `SELECT r.id, r.reference, r.title, r.page, r.sent_at,
         COALESCE((SELECT u.status FROM bug_report_updates u WHERE u.report_id=r.id ORDER BY u.id DESC LIMIT 1), 'submitted') AS status
       FROM bug_reports r WHERE r.sent_at IS NOT NULL AND r.id<?
       ORDER BY r.id DESC LIMIT 21`,
      cursor,
    ).all();
    const reports = results.slice(0, 20);
    const recipient = bugReportRecipient();
    const validRecipient = validMailAddress(recipient) ? recipient : null;
    const deliveryReady = Boolean(validRecipient && (await mailSettings(env, query))?.connection.fingerprint);
    return json({
      reports,
      next: results.length > 20 ? reports.at(-1).id : null,
      deliveryReady,
      recipient: validRecipient,
    });
  }
  if (path === '/api/admin/bug-report/update' && request.method === 'POST') {
    const active = bugReportActor;
    const { reference, status, note } = await body(request);
    if (typeof reference !== 'string' || !['submitted', 'acknowledged', 'in_progress', 'resolved'].includes(status) ||
        typeof note !== 'string' || !note.trim() || note.trim().length > 2000)
      fail(400, 'Choose a status and enter an update of up to 2,000 characters.');
    await rate(env, 'bug-report-update:' + active.email, 30, 3600);
    const update = await query(
      env,
      `INSERT INTO bug_report_updates(report_id,author,status,note,created_at)
       SELECT id,?,?,?,? FROM bug_reports WHERE reference=? AND sent_at IS NOT NULL
       RETURNING author,status,note,created_at`,
      active.email, status, note.trim(), Date.now(), reference,
    ).first();
    if (!update) fail(404, 'Bug report not found.');
    return json({ update }, 201);
  }
  if (path === '/api/admin/bug-report' && request.method === 'POST') {
    const active = bugReportActor;
    const input = await body(request);
    const { id } = input;
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))
      fail(400, 'The report reference is invalid.');
    const fields = [
      ['title', 'Title', 120, true],
      ['page', 'Page or screen', 300, false],
      ['actual', 'What happened', 2000, true],
      ['steps', 'Steps to reproduce', 2000, false],
      ['expected', 'Expected result', 1200, false],
    ];
    const values = {};
    const details = [];
    for (const [key, label, max, required] of fields) {
      const value = typeof input[key] === 'string' ? input[key].trim() : '';
      if ((required && !value) || value.length > max)
        fail(400, `Enter ${label.toLowerCase()} (up to ${max} characters).`);
      values[key] = value;
      if (value) details.push(`${label}\n${value}`);
    }

    let attachment;
    if (input.attachment) {
      const { name, content } = input.attachment;
      if (
        typeof name !== 'string' || name.length > 120 ||
        typeof content !== 'string' || content.length > 2796204 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(content) || content.length % 4
      ) fail(400, 'Attach one PNG, JPEG, WebP or PDF file up to 2 MB.');
      const bytes = Buffer.from(content, 'base64');
      const ext = name.toLowerCase().split('.').at(-1);
      const head = bytes.subarray(0, 12);
      const type =
        ext === 'png' && head.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
          ? 'image/png'
          : ['jpg', 'jpeg'].includes(ext) && head.subarray(0, 3).toString('hex') === 'ffd8ff'
            ? 'image/jpeg'
            : ext === 'webp' && head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP'
              ? 'image/webp'
              : ext === 'pdf' && head.toString('ascii', 0, 5) === '%PDF-'
                ? 'application/pdf'
                : null;
      if (!type || bytes.length > 2 * 1024 * 1024)
        fail(400, 'Attach one PNG, JPEG, WebP or PDF file up to 2 MB.');
      attachment = { filename: name.replace(/[^a-z0-9._ -]/gi, '_'), content, type };
    }

    const reference = 'TH-BUG-' + id.toUpperCase();
    const payloadHash = await hash(JSON.stringify([details, attachment]));
    const prior = await query(
      env, 'SELECT reporter,payload_hash,sent_at FROM bug_reports WHERE reference=?', reference,
    ).first();
    if (prior && (prior.reporter !== active.email || prior.payload_hash !== payloadHash))
      fail(409, 'This report reference belongs to another submission.');
    const recipient = bugReportRecipient();
    if (prior?.sent_at) return json({ reference, recipient: validMailAddress(recipient) ? recipient : null }, 200);
    const settings = await mailSettings(env, query);
    if (!validMailAddress(recipient) || !settings?.connection.fingerprint)
      fail(503, 'Bug report email is not configured. Connect an email provider in Account security.');

    await rate(env, 'bug-report:' + active.email, 5, 3600);
    const attempt = Date.now();
    const claim = await query(
      env,
      `INSERT INTO bug_reports(reference,reporter,title,page,steps,expected,actual,attachment_name,payload_hash,attempt_at)
       VALUES(?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(reference) DO UPDATE SET attempt_at=excluded.attempt_at
       WHERE bug_reports.reporter=excluded.reporter AND bug_reports.payload_hash=excluded.payload_hash
         AND bug_reports.sent_at IS NULL AND (bug_reports.attempt_at IS NULL OR bug_reports.attempt_at<?)
       RETURNING id`,
      reference, active.email, values.title, values.page, values.steps,
      values.expected, values.actual, attachment?.filename ?? null, payloadHash, attempt,
      attempt - 30000,
    ).first();
    if (!claim) fail(409, 'This report is already being processed. Wait a moment and try again.');
    try {
      await sendMail(
        settings.connection,
        recipient,
        `[${reference}] ${values.title.replace(/[\r\n]+/g, ' ')}`,
        [`Reference: ${reference}\nReported by: ${active.email}`, ...details].join('\n\n'),
        await hash(active.email + ':' + reference),
        attachment,
      );
    } catch {
      await query(env, 'UPDATE bug_reports SET attempt_at=NULL WHERE id=? AND attempt_at=?', claim.id, attempt).run();
      fail(502, 'The email provider could not confirm delivery. Your report is still in the form. Try again.');
    }
    await query(env, 'UPDATE bug_reports SET sent_at=?, attempt_at=NULL WHERE id=? AND attempt_at=?', Date.now(), claim.id, attempt).run();
    return json({ reference, recipient }, 201);
  }
  if (path === '/api/admin/mail' || path === '/api/admin/mail/test') {
    const { active } = await requireSystemAdmin(request, env, emailSettingsRole);
    if (path.endsWith('/test') && request.method === 'POST') {
      csrf(request, active);
      await rate(env, 'mail-test:' + active.email, 3, 3600);
      const { recipient: testRecipient } = await body(request);
      const settings = await mailSettings(env, query);
      const connection = settings?.connection;
      if (!connection?.fingerprint)
        fail(409, 'Save a configured email provider first.');
      const recipient = testRecipient === undefined ? settings.recipient : testRecipient;
      if (!validMailAddress(recipient)) fail(400, 'Enter one valid test email address.');
      const at = Date.now();
      let status = 'accepted';
      try {
        await sendMail(
          connection,
          recipient,
          'Techouse Construction | Email delivery test',
          `Techouse Construction sent this message to verify email delivery from the Back Office.\n\nNo inquiry was created and no action is required.\n\nOpen the Back Office\n${new URL('/office.html#/office/inquiries', env.OFFICE_ORIGIN || env.APP_ORIGIN)}`,
        );
      } catch (error) {
        console.warn('Techouse email test failed', {
          provider: settings.provider,
          httpStatus: Number.isInteger(error.providerStatus) ? error.providerStatus : null,
          reason: error.providerStatus ? 'provider_response' :
            error.name === 'TimeoutError' || error.name === 'AbortError' ? 'timeout' : 'request_error',
        });
        status = error.providerStatus === 429
          ? 'limited'
          : error.providerStatus === 401 || error.providerStatus === 403
            ? 'rejected'
            : 'failed';
      }
      if (connection.canConfigure)
        await query(
          env,
          `INSERT INTO mail_connections(provider,test_fingerprint,test_at,test_recipient,test_status)
           VALUES(?,?,?,?,?) ON CONFLICT(provider) DO UPDATE
           SET test_fingerprint=excluded.test_fingerprint,test_at=excluded.test_at,
               test_recipient=excluded.test_recipient,test_status=excluded.test_status
           WHERE mail_connections.test_at IS NULL OR mail_connections.test_at<=excluded.test_at`,
          settings.provider, connection.fingerprint, at, recipient, status,
        ).run();
      if (status !== 'accepted') {
        const messages = {
          limited: 'The provider rate limit or sending quota blocked this test.',
          rejected: 'The provider rejected the test. Check the API key, verified sender and allowed recipients.',
          failed: 'The provider did not accept the test. Try again or check the provider logs.',
        };
        return json({ error: messages[status], test: { at, recipient, status } }, 502);
      }
      await audit(env, active.email, 'mail_test_sent');
      return json({ ok: true, test: { at, recipient, status } });
    }
    if (path === '/api/admin/mail' && request.method === 'PUT') {
      csrf(request, active);
      await rate(env, 'mail-settings:' + active.email, 5, 900);
      const { provider, recipient, password, sender, apiKey, useWorkerSettings } = await body(request);
      const user = await query(
        env,
        'SELECT password FROM users WHERE email=?',
        active.email,
      ).first();
      if (
        typeof password !== 'string' ||
        password.length > 256 ||
        !(await verifyPassword(password, user.password))
      )
        fail(403, 'Confirm your current password.');
      if (!mailProviders.includes(provider) || !validMailAddress(recipient))
        fail(400, 'Choose a provider and enter one valid destination email.');
      if (sender !== undefined && sender !== '' && !validMailAddress(sender))
        fail(400, 'Enter a valid sender email address.');
      if (apiKey !== undefined && (typeof apiKey !== 'string' || apiKey.length > 512 || /[^!-~]/.test(apiKey)))
        fail(400, 'Enter a valid provider API key.');
      if (useWorkerSettings !== undefined && typeof useWorkerSettings !== 'boolean')
        fail(400, 'Choose whether to use the Worker settings.');
      if (useWorkerSettings && (sender || apiKey))
        fail(400, 'Clear the sender and API key fields to switch to the Worker settings.');
      const saveSettings = query(
        env,
        'INSERT INTO mail_settings(id,provider,recipient,since) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET provider=excluded.provider,recipient=excluded.recipient',
        provider,
        recipient,
        Date.now(),
      );
      if (sender || apiKey || useWorkerSettings) {
        const connection = await mailConnection(env, query, provider);
        if (!connection.canConfigure) fail(409, 'Apply the mail connection migration first.');
        const saveConnection = useWorkerSettings
          ? query(
              env,
              'UPDATE mail_connections SET sender=NULL,encrypted_key=NULL,test_fingerprint=NULL,test_at=NULL,test_recipient=NULL,test_status=NULL WHERE provider=?',
              provider,
            )
          : query(
              env,
              `INSERT INTO mail_connections(provider,sender,encrypted_key) VALUES(?,?,?)
               ON CONFLICT(provider) DO UPDATE SET
                 sender=COALESCE(excluded.sender,mail_connections.sender),
                 encrypted_key=COALESCE(excluded.encrypted_key,mail_connections.encrypted_key),
                 test_fingerprint=NULL,test_at=NULL,test_recipient=NULL,test_status=NULL`,
              provider,
              sender || null,
              apiKey ? encryptMailKey(env, provider, apiKey) : null,
            );
        await env.DB.batch([saveConnection, saveSettings]);
      } else {
        await saveSettings.run();
      }
      await audit(env, active.email, 'mail_settings_changed');
      return json({ ok: true });
    }
    if (path === '/api/admin/mail' && request.method === 'GET') {
      const settings = await mailSettings(env, query);
      const connections = await Promise.all(mailProviders.map(async (provider) => {
        const connection = settings?.provider === provider
          ? settings.connection
          : await mailConnection(env, query, provider);
        return [provider, {
          sender: connection.from,
          keySource: connection.keySource,
          ready: Boolean(connection.fingerprint),
          canConfigure: connection.canConfigure,
          lastTest: connection.lastTest,
        }];
      }));
      return json({
        provider: settings?.provider || 'resend',
        recipient: settings?.recipient || '',
        ready: Object.fromEntries(connections.map(([provider, connection]) => [provider, connection.ready])),
        connections: Object.fromEntries(connections),
      });
    }
    fail(405, 'Method not allowed.');
  }
  if (path === '/api/auth/login' && request.method === 'POST') {
    const address = network(request);
    await rate(env, 'login-ip:' + address, 30);
    const input = await body(request, PUBLIC_BODY_LIMIT);
    const email = String(input.email || '')
      .toLowerCase()
      .trim()
      .slice(0, 254);
    // Lock an account per network address, so an outsider guessing passwords cannot lock staff
    // out. The wider per-account cap still slows guessing spread across many addresses.
    await rate(env, 'login-user:' + address + ':' + email, 8);
    // A browser that has signed in to this account before has its own limit, so attempts made
    // elsewhere cannot keep its owner out.
    const device = await knownDevice(request, env, email);
    if (device) await rate(env, 'login-device:' + device, 10);
    else await rate(env, 'login-account:' + email, 60);
    const user = await query(env, 'SELECT * FROM users WHERE email=?', email).first();
    const dummy = 'scrypt$16384$8$5$00000000000000000000000000000000$' + '0'.repeat(64);
    if (typeof input.password !== 'string' || input.password.length > 256)
      fail(401, 'Invalid sign-in details.');
    const valid = await verifyPassword(input.password, user?.password || dummy);
    if (!valid || !user) {
      await audit(env, 'anonymous', 'login_failed');
      fail(401, 'Invalid sign-in details.');
    }
    await audit(env, email, 'password_verified');
    return authenticatorChallenge(env, email, user.mfa ? 'mfa' : 'enroll');
  }
  if (path === '/api/auth/verify' && request.method === 'POST') {
    const s = await session(request, env);
    if (!['mfa', 'enroll'].includes(s.kind)) fail(403, 'Sign in again.');
    csrf(request, s);
    const attempt = await query(
      env,
      'UPDATE sessions SET attempts=attempts+1 WHERE id=? AND attempts<5 RETURNING attempts',
      s.id,
    ).first();
    if (!attempt) fail(429, 'Too many verification attempts. Sign in again.');
    // The per-session cap resets with each new password sign-in, so also cap
    // second-factor guesses per account to slow TOTP guessing with a known password.
    await rate(env, 'mfa-user:' + s.email, 20, 3600);
    const input = await body(request, PUBLIC_BODY_LIMIT);
    const user = await query(env, 'SELECT * FROM users WHERE email=?', s.email).first();
    // The account can be removed while a sign-in is half done.
    if (!user) fail(401, 'Sign in again.');
    const expectedMfa = s.kind === 'enroll' ? s.secret : user.mfa;
    if (!expectedMfa) fail(401, 'Sign in again to set up your authenticator.');
    const secret = await seal(expectedMfa, env, true);
    const now = Math.floor(Date.now() / 30000);
    let step = -1;
    for (const n of [now - 1, now, now + 1])
      if (n > user.last_step && equal(input.code || '', await totp(secret, n))) step = n;
    let recovery = null;
    if (step < 0 && s.kind === 'mfa' && typeof input.code === 'string') {
      const codes = JSON.parse(user.recovery);
      const digest = await hash(input.code.trim());
      if (codes.includes(digest)) recovery = codes.filter((v) => v !== digest);
    }
    if (step < 0 && !recovery) fail(401, 'Invalid or already-used code.');
    let recoveryCodes;
    if (s.kind === 'enroll') {
      recoveryCodes = Array.from({ length: 8 }, () => random(12));
      const result = await query(
        env,
        'UPDATE users SET mfa=?,last_step=?,recovery=? WHERE email=? AND mfa IS NULL',
        s.secret,
        step,
        JSON.stringify(await Promise.all(recoveryCodes.map(hash))),
        s.email,
      ).run();
      if (!result.meta.changes) fail(409, 'Authenticator already enrolled. Sign in again.');
    } else {
      const result = recovery
        ? await query(
            env,
            'UPDATE users SET recovery=? WHERE email=? AND recovery=? AND mfa=?',
            JSON.stringify(recovery),
            s.email,
            user.recovery,
            expectedMfa,
          ).run()
        : await query(
            env,
            'UPDATE users SET last_step=? WHERE email=? AND last_step<? AND mfa=?',
            step,
            s.email,
            step,
            expectedMfa,
          ).run();
      if (!result.meta.changes) fail(401, 'Code already used.');
    }
    await query(
      env,
      'DELETE FROM sessions WHERE email=? AND EXISTS (SELECT 1 FROM users WHERE email=? AND mfa=?)',
      s.email,
      s.email,
      expectedMfa,
    ).run();
    const full = await issue(env, s.email, 'admin', null, expectedMfa);
    await audit(env, s.email, 'mfa_login');
    await notifyAccount(
      env,
      context,
      s.email,
      'New Techouse sign-in',
      'Your Techouse account signed in after authenticator verification. Contact your administrator if this was unexpected.',
    );
    const signedIn = json({ csrf: full.csrf, ...(recoveryCodes ? { recoveryCodes } : {}) }, 200, {
      'Set-Cookie': cookie(env, full.token, full.age),
    });
    signedIn.headers.append('Set-Cookie', await rememberDevice(env, s.email));
    return signedIn;
  }
  if (path === '/api/auth/session' && request.method === 'GET') {
    const s = await session(request, env, 'admin');
    const profile = await getUserProfile(env, s.email);
    return json({ email: s.email, csrf: s.csrf, name: profile.name, role: profile.role });
  }
  const accountResponse = await accountsRoute(request, env, path);
  if (accountResponse) return accountResponse;
  if (['/api/auth/password', '/api/auth/mfa/remove'].includes(path) && request.method === 'POST') {
    const active = await session(request, env, 'admin');
    csrf(request, active);
    await rate(env, 'account-security:' + active.email, 5);
    const input = await body(request);
    const user = await query(env, 'SELECT * FROM users WHERE email=?', active.email).first();
    if (
      typeof input.password !== 'string' ||
      input.password.length > 256 ||
      !(await verifyPassword(input.password, user.password))
    )
      fail(401, 'Re-verification failed.');
    const secret = await seal(user.mfa, env, true);
    const now = Math.floor(Date.now() / 30000);
    let step = -1;
    for (const n of [now - 1, now, now + 1])
      if (n > user.last_step && equal(input.code || '', await totp(secret, n))) step = n;
    let recovery = JSON.parse(user.recovery);
    if (step < 0) {
      const digest = await hash(String(input.code || '').trim());
      if (!recovery.includes(digest))
        fail(401, 'Use a fresh authenticator code or unused recovery code.');
      recovery = recovery.filter((x) => x !== digest);
    }
    const remove = path.endsWith('/remove');
    if (
      !remove &&
      (typeof input.newPassword !== 'string' ||
        input.newPassword.length < 16 ||
        input.newPassword.length > 256 ||
        input.newPassword === input.password)
    )
      fail(400, 'Choose a different password with 16–256 characters.');
    const result = await query(
      env,
      'UPDATE users SET password=?,mfa=?,last_step=?,recovery=? WHERE email=? AND password=? AND last_step=? AND recovery=?',
      remove ? user.password : await passwordHash(input.newPassword),
      remove ? null : user.mfa,
      remove ? -1 : Math.max(step, user.last_step),
      remove ? '[]' : JSON.stringify(recovery),
      user.email,
      user.password,
      user.last_step,
      user.recovery,
    ).run();
    if (!result.meta.changes) fail(409, 'Account changed. Sign in and try again.');
    await query(env, 'DELETE FROM sessions WHERE email=?', user.email).run();
    await audit(env, user.email, remove ? 'mfa_removed' : 'password_changed');
    if (remove)
      return authenticatorChallenge(env, user.email, 'enroll', {
        ok: true,
        reenroll: true,
        email: user.email,
      });
    return json({ ok: true, reenroll: false }, 200, {
      'Set-Cookie': cookie(env, '', 0),
    });
  }
  if (path === '/api/admin/bootstrap.js' && request.method === 'GET') {
    const active = await session(request, env, 'admin');
    const [saved, profile] = await Promise.all([
      getContent(env),
      getUserProfile(env, active.email),
    ]);
    const payload = JSON.stringify({
      email: active.email,
      name: profile.name,
      role: profile.role,
      csrf: active.csrf,
      ...(env.OFFICE_ORIGIN ? { publicOrigin: env.APP_ORIGIN } : {}),
      version: saved.version,
    }).replace(/</g, '\\u003c');
    return new Response(
      `window.TechouseAdmin=${payload};window.TechouseBoot=${JSON.stringify(saved.content).replace(/</g, '\\u003c')};`,
      { headers: { 'Content-Type': 'application/javascript' } },
    );
  }
  if (path === '/office.html') {
    try {
      await session(request, env, 'admin');
    } catch {
      return Response.redirect(new URL('/admin', url).href, 302);
    }
    let asset = await env.ASSETS.fetch(new Request(new URL('/office.html', url), request));
    if (!asset.ok) asset = await env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
    const html = (await asset.text()).replace(
      '<script src="icons.js',
      '<script src="/platform-mode.js"></script><script src="/api/admin/bootstrap.js"></script><script src="/secure-office.js" defer></script><script src="icons.js',
    );
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
  if (path === '/api/admin/media') {
    if (request.method === 'POST')
      return uploadMediaRoute(request, env, { session, csrf, fail, json, audit });
    fail(405, 'Method not allowed.');
  }
  if (path === '/api/auth/logout' && request.method === 'POST') {
    const s = await session(request, env);
    csrf(request, s);
    await query(env, 'DELETE FROM sessions WHERE id=?', s.id).run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(env, '', 0) });
  }
  if (path === '/api/admin/settings/unlock' && request.method === 'POST') {
    const active = await session(request, env, 'admin');
    csrf(request, active);
    if (ADMIN_ONLY.companySettings) await requireSystemAdmin(request, env, companySettingsRole);
    await rate(env, 'settings-unlock:' + active.email, 5);
    const input = await body(request);
    const user = await query(env, 'SELECT password FROM users WHERE email=?', active.email).first();
    if (
      !user ||
      typeof input.password !== 'string' ||
      input.password.length > 256 ||
      !(await verifyPassword(input.password, user.password))
    ) {
      await audit(env, active.email, 'settings_unlock_failed');
      fail(401, 'That password is not correct.');
    }
    const expires = Math.min(Date.now() + UNLOCK_SECONDS * 1000, active.expires);
    await audit(env, active.email, 'settings_unlocked');
    return json({ token: `${expires}.${await unlockSignature(env, active.id, expires)}`, expires });
  }
  if (path === '/api/admin/content') {
    const s = await session(request, env, 'admin');
    if (request.method === 'GET') return json(await getContent(env));
    if (request.method === 'PUT') {
      csrf(request, s);
      // Room for three new photos alongside older content that still carries photos inline.
      const input = await body(request, 12_000_000);
      const value = await storeMedia(env, validateContent(input.content));
      const { content: current, version } = await getContent(env);
      const changed = sensitiveChanged(current.settings || {}, value.settings);
      requireCurrentVersion(input.version, version);
      if (changed.length) await allowSettingsChange(request, env, s);
      const serialized = await saveContent(env, value, input.version);
      await pruneMedia(env, serialized);
      await audit(env, s.email, 'content_saved');
      if (changed.length) await audit(env, s.email, 'settings_changed:' + changed.join(','));
      return json(await getContent(env));
    }
    fail(405, 'Method not allowed.');
  }
  const cmsSectionMatch = path.match(/^\/api\/admin\/cms\/(projects|posts|products|settings|text|images)$/);
  if (cmsSectionMatch) {
    const s = await session(request, env, 'admin');
    const section = cmsSectionMatch[1];
    if (request.method === 'GET') {
      const current = await getContent(env);
      return json({ [section]: current.content[section], version: current.version });
    }
    if (request.method === 'PUT') {
      csrf(request, s);
      const input = await body(request, 12_000_000);
      const current = await getContent(env);
      const merged = { ...current.content, [section]: input[section] };
      const value = await storeMedia(env, validateContent(merged));
      const changed =
        section === 'settings' ? sensitiveChanged(current.content.settings || {}, value.settings) : [];
      const expectedVersion = input.version ?? current.version;
      requireCurrentVersion(expectedVersion, current.version);
      if (changed.length) await allowSettingsChange(request, env, s);
      const serialized = await saveContent(env, value, expectedVersion);
      await pruneMedia(env, serialized);
      await audit(env, s.email, `cms_${section}_saved`);
      if (changed.length) await audit(env, s.email, 'settings_changed:' + changed.join(','));
      return json(await getContent(env));
    }
    fail(405, 'Method not allowed.');
  }
  if (path === '/api/admin/calendar')
    return calendarView(request, env, { session, rate, json, fail });
  const insight = await insightsRoute(request, env, path, {
    query,
    rate,
    body,
    fail,
    json,
    hash,
    session,
    csrf,
    audit,
    equal,
    verifyPassword,
    getUserProfile,
    // Runs after the answer is sent, so a slow email provider never holds up the visitor.
    later: async (job) => (context?.waitUntil ? context.waitUntil(job) : job),
  });
  if (insight) return insight;
  if (path.startsWith('/api/')) fail(404, 'Not found.');
  if (!['GET', 'HEAD'].includes(request.method)) fail(405, 'Method not allowed.');
  if (signInPage) {
    const asset = await env.ASSETS.fetch(new Request(new URL('/admin.html', url), request));
    if (!onOffice || !asset.ok || request.method === 'HEAD') return asset;
    const html = (await asset.text()).replace('href="/"', `href="${new URL('/', env.APP_ORIGIN).href}"`);
    return new Response(html, { status: asset.status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  // Public pages (/, /partnership, /divisions/solar …) all serve the app shell with their own
  // title, description and canonical address; other extensionless addresses get it with a 404.
  const publicPage = !onOffice && isPublicPath(path);
  if (publicPage || (isPageLike(path) && !onOffice)) {
    const shell = await env.ASSETS.fetch(new Request(new URL('/index.html', url)));
    if (!shell.ok) return shell;
    const { content, defaults } = publicPage ? await publicContent(env, context) : { content: null };
    const page = pageHtml(await shell.text(), {
      path: publicPage ? path : '/not-found',
      content,
      official: onOfficialSite ? officialOrigin : '',
    });
    const html = page.html.replace(
      '<script src="icons.js',
      '<script src="/platform-mode.js"></script><script src="/api/bootstrap.js"></script><script src="icons.js',
    );
    const headers = new Headers(shell.headers);
    // The HTML differs per page, so the shell file's validators do not describe it.
    headers.delete('ETag');
    headers.delete('Last-Modified');
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'no-cache');
    return new Response(request.method === 'HEAD' ? null : html, {
      // Without the saved content a missing story or project may well exist: say "try later".
      status: page.found ? 200 : defaults ? 503 : 404,
      headers,
    });
  }
  const asset = await env.ASSETS.fetch(request);
  return asset;
}
export default {
  async fetch(request, env, context) {
    let response;
    try {
      response = await route(request, env, context);
    } catch (error) {
      if (!error.status) console.error('Unhandled request error', request.method, new URL(request.url).pathname, error);
      response = json(
        {
          error: error.status ? error.message : 'Server error. Please try again.',
        },
        error.status || 500,
      );
    }
    const headers = new Headers(response.headers);
    if (env.OFFICE_ORIGIN === new URL(request.url).origin)
      headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    const pathname = new URL(request.url).pathname;
    const publicPage = isPublicPath(pathname);
    // Unknown extensionless addresses (/foo/bar) get the app shell with a 404; its <base href="/">
    // must be allowed too, or a nested address loads every script and style from the wrong folder.
    const appShell =
      publicPage ||
      (env.OFFICE_ORIGIN !== new URL(request.url).origin &&
        isPageLike(pathname) &&
        String(response.headers.get('Content-Type')).startsWith('text/html'));
    const scriptSources = publicPage
      ? "'self' https://maps.googleapis.com https://maps.gstatic.com"
      : "'self'";
    headers.set(
      'Content-Security-Policy',
      // Google Maps (solar inquiry property pin) needs its documented script, image, data and
      // worker sources; everything else stays on this origin.
      `default-src 'self'; script-src ${scriptSources}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://maps.geoapify.com https://static-map-tiles-api.arcgis.com https://ibasemaps-api.arcgis.com https://*.googleapis.com https://*.gstatic.com *.google.com *.googleusercontent.com; connect-src 'self' https://*.googleapis.com *.google.com https://*.gstatic.com data: blob:; worker-src blob:; frame-src 'self' *.google.com https://cal.com https://app.cal.com; object-src 'none'; base-uri ${appShell ? "'self'" : "'none'"}; form-action 'self'; frame-ancestors 'self'`,
    );
    if (env.COOKIE_SECURE !== 'false') headers.set('Strict-Transport-Security', 'max-age=31536000');
    if (
      new URL(request.url).pathname.startsWith('/api/') ||
      new URL(request.url).pathname.startsWith('/admin') ||
      new URL(request.url).pathname === '/office.html'
    )
      headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers });
  },
  async scheduled(event, env) {
    const now = Date.now();
    // Run each daily job on its own, so one failure does not skip the rest (such as the digest).
    const failures = [];
    const step = async (name, job) => {
      try {
        await job();
      } catch (error) {
        console.error('Scheduled job failed', name, error);
        failures.push(name);
      }
    };
    await step('sessions', () => query(env, 'DELETE FROM sessions WHERE expires<?', now).run());
    await step('limits', () => query(env, 'DELETE FROM limits WHERE expires<?', now).run());
    await step('audit', () => query(env, 'DELETE FROM audit WHERE time<?', now - 90 * 86400000).run());
    await step('insights', () => pruneInsights(env, query, now));
    await step('inquiry codes', async () => {
      if (await inquiryEmailRequired(env, query))
        await query(env, 'DELETE FROM inquiry_email_codes WHERE expires<=?', now).run();
    });
    await step('digest', async () => {
      const settings = await mailSettings(env, query);
      if (settings?.connection.fingerprint) {
        await query(env, 'DELETE FROM password_resets WHERE expires<?', now).run();
        await sendInquiryDigest(env, query, event?.scheduledTime ?? now, settings);
      }
    });
    if (failures.length) throw Error('Scheduled jobs failed: ' + failures.join(', '));
  },
};
