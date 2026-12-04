// Read-only viewing of one configured team calendar. Provider credentials stay in the Worker.
const timezone = 'Asia/Manila';
const day = 86_400_000;
const manilaOffset = 8 * 3_600_000;
const microsoftScope = 'https://graph.microsoft.com/Calendars.ReadBasic';

function manilaMidnight(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return NaN;
  const utc = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(utc) && new Date(utc).toISOString().slice(0, 10) === date
    ? utc - manilaOffset
    : NaN;
}

export function calendarRange(request, fail) {
  const dates = new URL(request.url).searchParams;
  const first = dates.get('from');
  const last = dates.get('to');
  const from = manilaMidnight(first);
  const to = manilaMidnight(last);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 45 * day)
    fail(400, 'Choose a valid calendar date range of up to 45 days.');
  return { first, last, from, to };
}

async function readJson(url, options = {}) {
  const response = await fetch(url.toString(), {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Error('Calendar provider request failed.');
  return response.json();
}

function normalizeEvent(event, google) {
  if (google ? event.status === 'cancelled' : event.isCancelled) return null;
  const allDay = google ? Boolean(event.start?.date) : Boolean(event.isAllDay);
  const toUtc = (value) => {
    if (!value) return '';
    const date = Date.parse(value);
    return Number.isFinite(date) ? new Date(date).toISOString() : '';
  };
  const graphTime = (value) => {
    const raw = value?.dateTime;
    if (!raw) return '';
    // Graph returns UTC when requested below, but its dateTime field can omit the offset.
    const timestamp = toUtc(/(?:z|[+-]\d{2}:\d{2})$/i.test(raw) ? raw : raw + 'Z');
    return timestamp && allDay
      ? new Date(Date.parse(timestamp) + manilaOffset).toISOString().slice(0, 10)
      : timestamp;
  };
  const start = google
    ? allDay ? event.start.date : toUtc(event.start?.dateTime)
    : graphTime(event.start);
  const end = google
    ? allDay ? event.end?.date : toUtc(event.end?.dateTime)
    : graphTime(event.end);
  if (!event.id || !start || !end) return null;
  const privateEvent = google
    ? ['private', 'confidential'].includes(event.visibility)
    : ['private', 'confidential', 'personal'].includes(event.sensitivity);
  return {
    id: event.id,
    title: privateEvent ? 'Busy' : (google ? event.summary : event.subject) || 'Untitled event',
    start,
    end,
    allDay,
  };
}

export async function calendarView(request, env, { session, rate, json, fail }) {
  if (request.method !== 'GET') fail(405, 'Method not allowed.');
  const user = await session(request, env, 'admin');
  const { from, to } = calendarRange(request, fail);

  const provider = env.CALENDAR_PROVIDER;
  if (!provider) return json({ provider: null, configured: false, timezone, events: [] });
  const google = provider === 'google';
  const tenant = env.CALENDAR_MICROSOFT_TENANT_ID;
  if (
    (!google && provider !== 'microsoft') ||
    (!google && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(tenant || '')) ||
    !env.CALENDAR_ID || !env.CALENDAR_CLIENT_ID || !env.CALENDAR_CLIENT_SECRET ||
    !env.CALENDAR_REFRESH_TOKEN
  )
    fail(503, 'The team calendar connection is incomplete.');
  await rate(env, 'calendar-view:' + user.email, 30, 60);

  const calendarId = encodeURIComponent(env.CALENDAR_ID);
  const tokenUrl = google
    ? 'https://oauth2.googleapis.com/token'
    : `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`;
  const feed = new URL(
    google
      ? `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`
      : `https://graph.microsoft.com/v1.0/me/calendars/${calendarId}/calendarView`,
  );
  const start = new Date(from).toISOString();
  const end = new Date(to).toISOString();
  const params = google
    ? {
        timeMin: start, timeMax: end, singleEvents: 'true', maxResults: '100',
        fields: 'nextPageToken,items(id,summary,visibility,status,start,end)',
      }
    : {
        startDateTime: start, endDateTime: end, $top: '100',
        $select: 'id,subject,sensitivity,start,end,isAllDay,isCancelled',
      };
  feed.search = new URLSearchParams(params).toString();
  try {
    const tokenRequest = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: env.CALENDAR_REFRESH_TOKEN,
      client_id: env.CALENDAR_CLIENT_ID,
      client_secret: env.CALENDAR_CLIENT_SECRET,
    });
    // Google keeps the scope of the original grant. Ask Microsoft for Basic read access only.
    if (!google) tokenRequest.set('scope', microsoftScope);
    const auth = await readJson(tokenUrl, { method: 'POST', body: tokenRequest });
    if (!auth.access_token) throw Error('Calendar token missing.');
    const headers = { Authorization: 'Bearer ' + auth.access_token };
    if (!google) headers.Prefer = 'outlook.timezone="UTC"';
    const events = [];
    let next = feed;
    for (let page = 0; next && page < 5; page++) {
      const data = await readJson(next, { headers });
      const items = google ? data.items : data.value;
      if (!Array.isArray(items)) throw Error('Invalid calendar event list.');
      for (const item of items) {
        const event = normalizeEvent(item, google);
        if (event) events.push(event);
      }
      if (google) {
        next = data.nextPageToken ? new URL(feed) : null;
        next?.searchParams.set('pageToken', data.nextPageToken);
      } else {
        next = data['@odata.nextLink'] ? new URL(data['@odata.nextLink']) : null;
        // Never forward a delegated token to a different host or calendar.
        if (next && (next.origin !== feed.origin || next.pathname !== feed.pathname))
          throw Error('Unexpected calendar page URL.');
      }
    }
    if (next) fail(422, 'Too many calendar events. Choose a shorter date range.');
    events.sort((a, b) => a.start.localeCompare(b.start));
    return json({ provider, configured: true, timezone, events });
  } catch (error) {
    if (error.status === 422) throw error;
    fail(502, 'The team calendar could not be loaded. Try again or check the connection.');
  }
}
