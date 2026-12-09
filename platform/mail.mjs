import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

const providers = {
  resend: {
    key: 'RESEND_API_KEY',
    htmlField: 'html',
    url: 'https://api.resend.com/emails',
    request: (key, from, to, subject, text, idempotencyKey) => ({
      headers: {
        Authorization: 'Bearer ' + key,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: { from, to: [to], subject, text },
    }),
  },
  postmark: {
    key: 'POSTMARK_API_KEY',
    htmlField: 'HtmlBody',
    url: 'https://api.postmarkapp.com/email',
    request: (key, from, to, subject, text) => ({
      headers: { 'X-Postmark-Server-Token': key },
      body: { From: from, To: to, Subject: subject, TextBody: text, MessageStream: 'outbound' },
    }),
  },
  brevo: {
    key: 'BREVO_API_KEY',
    htmlField: 'htmlContent',
    url: 'https://api.brevo.com/v3/smtp/email',
    request: (key, from, to, subject, text) => ({
      headers: { 'api-key': key },
      body: { sender: { email: from }, to: [{ email: to }], subject, textContent: text },
    }),
  },
};

export const mailProviders = Object.keys(providers);

export const validMailAddress = (value) =>
  typeof value === 'string' && value.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);

const mailKey = (env) =>
  createHmac('sha256', Buffer.from(env.AUTH_KEY, 'hex')).update('techouse mail credentials').digest();

export function encryptMailKey(env, provider, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', mailKey(env), iv);
  cipher.setAAD(Buffer.from(provider));
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('hex')).join('.');
}

function decryptMailKey(env, provider, sealed) {
  const [iv, tag, data] = sealed.split('.').map((part) => Buffer.from(part, 'hex'));
  const cipher = createDecipheriv('aes-256-gcm', mailKey(env), iv);
  cipher.setAAD(Buffer.from(provider));
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString('utf8');
}

export async function mailConnection(env, query, provider) {
  let stored;
  let canConfigure = true;
  try {
    stored = await query(env, 'SELECT * FROM mail_connections WHERE provider=?', provider).first();
  } catch (error) {
    if (!/no such table: mail_connections\b/i.test(error.message)) throw error;
    canConfigure = false;
  }
  const from = stored?.sender || env.MAIL_FROM || '';
  let key = env[providers[provider].key] || '';
  if (stored?.encrypted_key) {
    try {
      key = decryptMailKey(env, provider, stored.encrypted_key);
    } catch {
      key = '';
    }
  }
  const fingerprint = key && from
    ? createHmac('sha256', mailKey(env)).update(JSON.stringify([provider, from, key])).digest('hex')
    : '';
  return {
    provider, from, key, canConfigure, fingerprint,
    keySource: stored?.encrypted_key ? 'backoffice' : key ? 'worker' : null,
    lastTest: fingerprint && stored?.test_fingerprint === fingerprint
      ? { at: stored.test_at, recipient: stored.test_recipient, status: stored.test_status }
      : null,
  };
}

export async function mailSettings(env, query) {
  let settings;
  try {
    settings = await query(env, 'SELECT provider,recipient,since FROM mail_settings WHERE id=1').first();
  } catch (error) {
    if (!/no such table: mail_settings\b/i.test(error.message)) throw error;
  }
  if (!settings) return null;
  return { ...settings, connection: await mailConnection(env, query, settings.provider) };
}

function brandedEmail(text) {
  const escape = (value) =>
    value.replace(/[&<>"']/g, (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
    );
  const content = text.split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) => {
    const safe = escape(part);
    return i % 2 ? `<a href="${safe}">${safe}</a>` : safe.replace(/\r?\n/g, '<br>');
  }).join('');
  return `<!doctype html><html lang="en"><body style="margin:0;background:#fff;color:#18372e;font:16px/1.55 Arial,sans-serif"><div style="max-width:600px;margin:0 auto;padding:24px"><img src="https://techouseph.com/assets/techouse-logo-horizontal.png" width="180" height="60" alt="Techouse Construction" style="display:block;margin-bottom:24px"><div style="overflow-wrap:anywhere">${content}</div></div></body></html>`;
}

export async function sendMail(connection, to, subject, text, idempotencyKey, attachment) {
  if (!connection?.fingerprint) throw Error('Email provider is not configured.');
  const { key, from, provider } = connection;
  const { url, request, htmlField } = providers[provider];
  const { headers, body } = request(key, from, to, subject, text, idempotencyKey);
  body[htmlField] = brandedEmail(text);
  if (attachment) {
    const { filename, content, type } = attachment;
    if (provider === 'resend') body.attachments = [{ filename, content }];
    if (provider === 'postmark')
      body.Attachments = [{ Name: filename, Content: content, ContentType: type }];
    if (provider === 'brevo') body.attachment = [{ name: filename, content }];
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    // Workers supports manual redirects. The status check below rejects them.
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Object.assign(Error('Email provider rejected delivery.'), {
    providerStatus: response.status,
  });
}

export async function sendInquiryDigest(env, query, now, settings) {
  if (!settings?.recipient || !settings.connection.fingerprint) return;
  const dayLength = 86400000;
  const offset = 8 * 3600000;
  // The noon Manila run reports the previous complete calendar day.
  const end = Math.floor((now + offset) / dayLength) * dayLength - offset;
  const day = new Date(end - dayLength + offset).toISOString().slice(0, 10);
  const { total } = await query(
    env,
    "SELECT COUNT(*) AS total FROM inquiries WHERE created>=? AND created<? AND status<>'spam'",
    Math.max(settings.since, end - dayLength),
    end,
  ).first();
  if (!total) return;
  const claim = await query(
    env,
    'INSERT INTO mail_digests(day,claimed) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET claimed=excluded.claimed WHERE sent=0 AND claimed<? RETURNING day',
    day,
    now,
    now - 60000,
  ).first();
  if (!claim) return;
  await sendMail(
    settings.connection,
    settings.recipient,
    `Techouse inquiry digest · ${day}`,
    `${total} new ${total === 1 ? 'inquiry' : 'inquiries'} on ${day} (Philippine time). Open the back office to review them:\n${new URL('/office.html#/office/inquiries', env.OFFICE_ORIGIN || env.APP_ORIGIN)}`,
    `techouse-inquiry-digest-${day}`,
  );
  await query(env, 'UPDATE mail_digests SET sent=1 WHERE day=?', day).run();
}
