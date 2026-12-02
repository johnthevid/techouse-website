export const mailProviders = ['resend', 'postmark'];

export function mailReady(env, provider) {
  return Boolean(
    env.MAIL_FROM && (provider === 'resend' ? env.RESEND_API_KEY : env.POSTMARK_API_KEY),
  );
}

export async function mailSettings(env, query) {
  return query(env, 'SELECT provider,recipient,since FROM mail_settings WHERE id=1').first();
}

export async function sendMail(env, provider, to, subject, text, idempotencyKey) {
  if (!mailProviders.includes(provider) || !mailReady(env, provider))
    throw new Error('Email provider is not configured.');
  const resend = provider === 'resend';
  const response = await fetch(
    resend ? 'https://api.resend.com/emails' : 'https://api.postmarkapp.com/email',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(resend
          ? {
              Authorization: 'Bearer ' + env.RESEND_API_KEY,
              ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
            }
          : { 'X-Postmark-Server-Token': env.POSTMARK_API_KEY }),
      },
      body: JSON.stringify(
        resend
          ? { from: env.MAIL_FROM, to: [to], subject, text }
          : {
              From: env.MAIL_FROM,
              To: to,
              Subject: subject,
              TextBody: text,
              MessageStream: 'outbound',
            },
      ),
      signal: AbortSignal.timeout(8000),
    },
  );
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
