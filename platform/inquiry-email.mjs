import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { inquiryEmailLayout, mailSettings, sendMail } from './mail.mjs';
import { pinEmailMap } from './pin-tiles.mjs';
import { network, overLimit } from './auth.mjs';

export async function inquiryEmailSettings(env, query) {
  let saved;
  try {
    saved = await query(env, 'SELECT required FROM inquiry_email_settings WHERE id=1').first();
  } catch (error) {
    if (!/no such table: inquiry_email_settings\b/i.test(error.message)) throw error;
    return { required: env.INQUIRY_OTP_ENABLED === 'true', available: false };
  }
  return {
    required: saved ? saved.required === 1 : env.INQUIRY_OTP_ENABLED === 'true',
    available: true,
  };
}

export async function inquiryEmailRequired(env, query) {
  return (await inquiryEmailSettings(env, query)).required;
}

export async function inquiryEmailReadiness(env, query) {
  const schema = await query(
    env,
    "SELECT name FROM sqlite_master WHERE type='table' AND name='inquiry_email_codes'",
  ).first();
  if (!schema) return 'Apply the inquiry email code migration before enabling verification.';
  const settings = await mailSettings(env, query);
  if (!settings?.connection.fingerprint)
    return 'Configure an email provider and sender before enabling verification.';
  if (settings.provider === 'resend' && /@resend\.dev(?:>|\s|$)/i.test(settings.connection.from))
    return 'Use a verified Resend sender that can reach customer inboxes before enabling verification.';
  return '';
}
// Set for an hour when the email provider itself refuses because its allowance is used up.
const PROVIDER_FULL = 'inquiry-email-provider-full';

// Codes sent in a day: in total (the email provider's allowance) and to one network.
const dailyCodes = (request) => [
  [`inquiry-email-send-day:${network(request)}`, 20],
  ['inquiry-email-send-all', 75],
];

/** True once no more codes can be sent today. Inquiries are then accepted without one. */
export async function inquiryCodesUsedUp(request, env) {
  if (await overLimit(env, PROVIDER_FULL, 0)) return true;
  for (const [id, max] of dailyCodes(request)) if (await overLimit(env, id, max)) return true;
  return false;
}
const emailKey = (env, email) => digest(env, 'email', email.trim().toLowerCase());
const digest = (env, purpose, value) =>
  createHmac('sha256', Buffer.from(env.AUTH_KEY, 'hex'))
    .update(`inquiry-email:${purpose}:${value}`)
    .digest('hex');
const identifier = () => randomBytes(32).toString('hex');
const validIdentifier = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export async function inquiryEmailRoute(request, env, action, { query, rate, body, fail, json }) {
  if (!(await inquiryEmailRequired(env, query))) {
    // A page opened during a database fault may still ask for a code. Let its inquiry through.
    if (action === 'send') return json({ unverified: true });
    fail(404, 'Email verification is unavailable.');
  }
  await rate(env, `inquiry-email:${action}:${network(request)}`, action === 'send' ? 10 : 40);
  const input = await body(request);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (
    email.length > 200 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)
  )
    fail(400, 'Enter a valid email address.');
  const key = emailKey(env, email);
  if (action === 'verify') {
    if (
      !validIdentifier(input.challenge) ||
      typeof input.code !== 'string' ||
      !/^\d{6}$/.test(input.code)
    )
      fail(400, 'Enter the six-digit code from your email.');
    const proof = identifier();
    const codeDigest = digest(env, 'code', input.challenge + ':' + input.code);
    const now = Date.now();
    const result = await query(
      env,
      `UPDATE inquiry_email_codes SET attempts=attempts+1,
       expires=CASE WHEN digest=? THEN ? ELSE expires END,
       proof=CASE WHEN digest=? THEN ? ELSE NULL END
       WHERE challenge=? AND email_key=? AND expires>? AND attempts<5 AND proof IS NULL
       RETURNING proof`,
      codeDigest,
      now + 30 * 60000,
      codeDigest,
      digest(env, 'proof', proof),
      input.challenge,
      key,
      now,
    ).first();
    if (!result?.proof)
      fail(400, 'This code is incorrect or expired. Check it or request a new one.');
    return json({ proof });
  }
  const settings = await mailSettings(env, query);
  if (!settings?.connection.fingerprint)
    fail(503, 'Email verification is unavailable. Please call or email Techouse for a quote.');
  await rate(env, 'inquiry-email-resend:' + key, 1, 60);
  await rate(env, 'inquiry-email-hour:' + key, 5, 3600);
  try {
    for (const [id, max] of dailyCodes(request)) await rate(env, id, max, 86400);
  } catch (error) {
    if (error.status !== 429) throw error;
    // Never turn a customer away because the codes ran out; the team checks the address instead.
    return json({ unverified: true });
  }
  const code = String(randomInt(1000000)).padStart(6, '0');
  const challenge = identifier();
  await query(
    env,
    `INSERT INTO inquiry_email_codes(challenge,email_key,digest,expires) VALUES(?,?,?,?)
     ON CONFLICT(email_key) DO UPDATE SET challenge=excluded.challenge,digest=excluded.digest,
     expires=excluded.expires,attempts=0,proof=NULL`,
    challenge,
    key,
    digest(env, 'code', challenge + ':' + code),
    Date.now() + 10 * 60000,
  ).run();
  try {
    await sendMail(
      settings.connection,
      email,
      'Techouse Construction | Your quote verification code',
      `Enter this code on the Techouse Construction quote form to verify your email address.\n\n${code}\n\nThis code expires in 10 minutes. If you did not request a quote, you can ignore this email.`,
    );
  } catch (error) {
    await query(env, 'DELETE FROM inquiry_email_codes WHERE challenge=?', challenge).run();
    if (error.providerStatus === 429) {
      await rate(env, PROVIDER_FULL, Infinity, 3600);
      return json({ unverified: true });
    }
    fail(502, 'We could not send the code. Try again in a minute or contact Techouse.');
  }
  return json({ challenge }, 201);
}

/** The stored proof that this email was verified, or null. It is used up only when the inquiry is
 * saved (see saveInquiry in insights.mjs), so a failed save does not cost the visitor a new code. */
export async function inquiryProof(env, query, email, proof) {
  if (!validIdentifier(proof)) return null;
  const values = [emailKey(env, email), digest(env, 'proof', proof), Date.now()];
  const found = await query(
    env,
    'SELECT 1 AS ok FROM inquiry_email_codes WHERE email_key=? AND proof=? AND expires>?',
    ...values,
  ).first();
  return found ? values : null;
}

export const divisionNames = {
  solar: 'Solar Energy',
  construction: 'Construction',
  prefabrication: 'Prefabricated Buildings',
  development: 'Real Estate Development',
  elevators: 'Elevator Engineering',
};

const detailLabels = {
  roofType: 'Roof type',
  service: 'Service',
  building: 'Building type',
  elevatorType: 'Elevator type',
  capacity: 'Elevator capacity (kg)',
  item: 'Items transported',
  doors: 'Doors',
  machineRoom: 'Machine room',
  shaft: 'Shaft',
  timeline: 'Timeline',
  condition: 'Current condition',
  age: 'Equipment age',
  contract: 'Maintenance contract',
  scope: 'Project scope',
  brand: 'Equipment brand',
  stopped: 'Elevator stopped',
  client: 'Existing Techouse client',
  floors: 'Floors',
  units: 'Units',
  quantity: 'Quantity',
  part: 'Part',
  partNumber: 'Part number',
  model: 'Model',
  issues: 'Reported issues',
};

const detailValues = {
  install: 'New installation',
  maintenance: 'Maintenance and repair',
  modernisation: 'Modernisation and replacement',
  parts: 'Parts and components',
  '2-opposite': '2 opposite doors',
  '2-adjacent': '2 adjacent doors',
  under10: 'Under 10 years',
  '10to20': '10–20 years',
  over20: 'Over 20 years',
  '3m': 'Within 3 months',
  '6m': 'Within 6 months',
  '12m': 'Within 12 months',
};

export async function emailInquiryTicket(env, query, id, record, { details, site, sector, savings }) {
  try {
    const settings = await mailSettings(env, query);
    if (!settings) return false;
    const fields = [
      ['Reference', id],
      ['Division', divisionNames[record.division]],
      ['Name', record.name],
      ['Email', record.email],
      ['Mobile number', record.phone],
      ['Company', record.company],
      ['Project location', record.location],
      ['Size or required capacity', record.capacity],
      ['Property type', sector],
      ['Estimated monthly solar savings', savings ? `PHP ${savings.toLocaleString('en-PH')}` : ''],
      ...Object.entries(details || {}).map(([key, value]) => [
        detailLabels[key] || key,
        Array.isArray(value) ? value.join(', ') : detailValues[value] || value,
      ]),
      ['Estimated roof area', site?.roofArea ? `${site.roofArea} m²` : ''],
      ['Property pin', site ? `https://www.google.com/maps/search/?api=1&query=${site.lat},${site.lng}` : ''],
    ].filter(([, value]) => value);
    const intro = 'Thank you for requesting a quote from Techouse Construction. We’ve received your request.';
    // The roof pin's satellite thumbnail rides in the same email as linked images (no attachment).
    const map = await pinEmailMap(env, env.APP_ORIGIN, site).catch(() => '');
    const next = 'Our team will review your project and contact you shortly using the contact details you provided. Please include your reference number if you contact us.';
    await sendMail(
      settings.connection,
      record.email,
      `Techouse Construction | Inquiry received · ${id}`,
      [
        intro,
        fields.map(([label, value]) => `${label}: ${value}`).join('\n'),
        'Project requirements\n' + record.requirements,
        'What happens next\n' + next,
      ].join('\n\n'),
      'techouse-inquiry-ticket-' + id,
      undefined,
      inquiryEmailLayout({
        title: 'Your inquiry has been received',
        intro,
        fields,
        sections: [['Project requirements', record.requirements], ['What happens next', next]],
        map,
      }),
    );
    return true;
  } catch {
    console.error('Techouse inquiry ticket delivery failed.');
    return false;
  }
}
