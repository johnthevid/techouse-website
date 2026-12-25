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

const escapeEmail = (value) =>
  String(value).replace(/[&<>"']/g, (character) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
  );

const emailText = (text) => String(text).split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) => {
  const safe = escapeEmail(part);
  return i % 2 ? `<a href="${safe}" style="color:#235840">${safe}</a>` : safe.replace(/\r?\n/g, '<br>');
}).join('');

function brandedEmail(content) {
  return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f4f6f2;color:#18372e;font:16px/1.55 Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:20px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" align="center" style="max-width:600px;background:#fff"><tr><td style="padding:24px;border-top:4px solid #235840"><img src="https://techouseph.com/assets/techouse-logo-horizontal.png" width="180" height="60" alt="Techouse Construction" style="display:block;margin-bottom:24px"><div style="overflow-wrap:anywhere">${content}</div></td></tr></table></td></tr></table></body></html>`;
}

export function inquiryEmailLayout({ title, intro, fields, sections = [], action, map = '' }) {
  const rows = fields.map(([label, value]) =>
    `<dt style="margin:0;color:#37574c;font-size:13px;font-weight:bold">${escapeEmail(label)}</dt><dd style="margin:0 0 12px">${emailText(value)}</dd>`,
  ).join('');
  const blocks = sections.map(([heading, text]) =>
    `<h2 style="margin:24px 0 6px;font-size:18px">${escapeEmail(heading)}</h2><p style="margin:0 0 12px">${emailText(text)}</p>`,
  ).join('');
  const button = action
    ? `<p style="margin:24px 0 0"><a href="${escapeEmail(action.url)}" style="display:inline-block;background:#235840;color:#fff;padding:10px 16px;text-decoration:none;font-weight:bold">${escapeEmail(action.label)}</a></p>`
    : '';
  return brandedEmail(`<h1 style="margin:0 0 8px;font-size:26px;line-height:1.25">${escapeEmail(title)}</h1><p style="margin:0 0 20px">${emailText(intro)}</p>${map}<dl style="margin:0;padding:16px 16px 4px;background:#f1f5ee;border-left:3px solid #235840">${rows}</dl>${blocks}${button}`);
}

export async function sendMail(connection, to, subject, text, idempotencyKey, attachment, html) {
  if (!connection?.fingerprint) throw Error('Email provider is not configured.');
  const { key, from, provider } = connection;
  const { url, request, htmlField } = providers[provider];
  const { headers, body } = request(key, from, to, subject, text, idempotencyKey);
  body[htmlField] = html || brandedEmail(emailText(text));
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
  // Also covers the week before it, so a day whose email failed is sent on the next run.
  const failures = [];
  for (let back = 0; back < 7; back++) {
    try {
      await sendDayDigest(env, query, now, settings, end - back * dayLength);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) throw failures[0];
}

async function sendDayDigest(env, query, now, settings, end) {
  const dayLength = 86400000;
  const offset = 8 * 3600000;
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
  const reviewUrl = new URL('/office.html#/office/inquiries', env.OFFICE_ORIGIN || env.APP_ORIGIN).href;
  const summary = `${total} new ${total === 1 ? 'inquiry' : 'inquiries'}`;
  const intro = `${summary} on ${day} (Philippine time).`;
  const next = 'Open the Back Office to review the requests and follow up.';
  await sendMail(
    settings.connection,
    settings.recipient,
    `Techouse | ${summary} · ${day}`,
    `${intro}\n\n${next}\n${reviewUrl}`,
    `techouse-inquiry-digest-${day}`,
    undefined,
    inquiryEmailLayout({
      title: 'Daily inquiry summary',
      intro: next,
      fields: [['New inquiries', total], ['Reporting date (Philippine time)', day]],
      action: { url: reviewUrl, label: 'Review inquiries' },
    }),
  );
  await query(env, 'UPDATE mail_digests SET sent=1 WHERE day=?', day).run();
}

/** Tells the team straight away about a new inquiry or visit request. Like the daily summary, it
 * carries no customer details; those stay in the back office. Returns quietly on any failure:
 * the customer's request is already saved and the daily summary still counts it. */
export async function alertTeam(env, query, rate, { key, subject, title, fields }) {
  try {
    const settings = await mailSettings(env, query);
    if (!settings?.recipient || !settings.connection.fingerprint) return;
    // Leaves room in a small daily sending allowance for customer codes and password resets.
    await rate(env, 'team-alerts', 20, 86400);
    const url = new URL('/office.html#/office/inquiries', env.OFFICE_ORIGIN || env.APP_ORIGIN).href;
    const intro = 'Open the Back Office to see the details and reply.';
    await sendMail(
      settings.connection,
      settings.recipient,
      `Techouse | ${subject}`,
      [title, fields.map(([label, value]) => `${label}: ${value}`).join('\n'), `${intro}\n${url}`].join('\n\n'),
      'techouse-alert-' + key,
      undefined,
      inquiryEmailLayout({ title, intro, fields, action: { url, label: 'Open inquiries' } }),
    );
  } catch (error) {
    console.error('Techouse team alert was not sent.', error.status || error.providerStatus || error.name);
  }
}
