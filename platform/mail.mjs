const providers = {
  resend: {
    key: 'RESEND_API_KEY',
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
    url: 'https://api.postmarkapp.com/email',
    request: (key, from, to, subject, text) => ({
      headers: { 'X-Postmark-Server-Token': key },
      body: { From: from, To: to, Subject: subject, TextBody: text, MessageStream: 'outbound' },
    }),
  },
  brevo: {
    key: 'BREVO_API_KEY',
    url: 'https://api.brevo.com/v3/smtp/email',
    request: (key, from, to, subject, text) => ({
      headers: { 'api-key': key },
      body: { sender: { email: from }, to: [{ email: to }], subject, textContent: text },
    }),
  },
};

export const mailProviders = Object.keys(providers);

export function mailReady(env, provider) {
  return mailProviders.includes(provider) && Boolean(env.MAIL_FROM && env[providers[provider].key]);
}

export async function mailSettings(env, query) {
  return query(env, 'SELECT provider,recipient,since FROM mail_settings WHERE id=1').first();
}

export async function sendMail(env, provider, to, subject, text, idempotencyKey) {
  if (!mailReady(env, provider)) throw new Error('Email provider is not configured.');
  const { key, url, request } = providers[provider];
  const { headers, body } = request(env[key], env.MAIL_FROM, to, subject, text, idempotencyKey);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Email provider rejected delivery.');
}

export async function sendInquiryDigest(env, query, now) {
  const settings = await mailSettings(env, query);
  if (!settings?.recipient || !mailReady(env, settings.provider)) return;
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
    env,
    settings.provider,
    settings.recipient,
    `Techouse inquiry digest · ${day}`,
    `${total} new ${total === 1 ? 'inquiry' : 'inquiries'} on ${day} (Philippine time). Open the back office to review them:\n${new URL('/office.html#/office/inquiries', env.APP_ORIGIN)}`,
    `techouse-inquiry-digest-${day}`,
  );
  await query(env, 'UPDATE mail_digests SET sent=1 WHERE day=?', day).run();
}
