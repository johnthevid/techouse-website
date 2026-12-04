import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.mjs';

const calendarView = '/api/admin/calendar?from=2026-12-01&to=2026-12-08';
const config = {
  CALENDAR_ID: 'team@example.test',
  CALENDAR_CLIENT_ID: 'fixture-client',
  CALENDAR_CLIENT_SECRET: 'fixture-secret',
  CALENDAR_REFRESH_TOKEN: 'fixture-refresh',
};

test('staff calendar reads Google events live, expands recurring events and masks private titles', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.request(calendarView)).status, 401);
  await f.login();
  assert.deepEqual((await f.request(calendarView)).value, {
    provider: null,
    configured: false,
    timezone: 'Asia/Manila',
    events: [],
  });
  assert.equal((await f.request('/api/admin/calendar?from=2026-02-30&to=2026-03-04')).status, 400);
  assert.equal((await f.request('/api/admin/calendar?from=2026-01-01&to=2026-03-01')).status, 400);
  assert.equal((await f.request(calendarView, 'POST', {})).status, 405);
  Object.assign(f.env, { CALENDAR_PROVIDER: 'google' });
  assert.equal((await f.request(calendarView)).status, 503);
  Object.assign(f.env, config);
  const upstream = t.mock.method(globalThis, 'fetch', async (target, options) => {
    const url = new URL(target);
    if (url.host === 'oauth2.googleapis.com') {
      assert.equal(options.body.get('grant_type'), 'refresh_token');
      return Response.json({ access_token: 'fixture-access' });
    }
    assert.equal(url.host, 'www.googleapis.com');
    assert.equal(options.headers.Authorization, 'Bearer fixture-access');
    assert.equal(url.searchParams.get('timeMin'), '2026-11-30T16:00:00.000Z');
    assert.equal(url.searchParams.get('singleEvents'), 'true');
    if (url.searchParams.has('pageToken')) {
      return Response.json({
        items: [{
          id: 'all-day',
          summary: 'Team leave',
          start: { date: '2026-12-04' },
          end: { date: '2026-12-05' },
        }],
      });
    }
    return Response.json({
      nextPageToken: 'next-page',
      items: [{
        id: 'private',
        summary: 'Sensitive title',
        description: 'Sensitive details',
        visibility: 'private',
        start: { dateTime: '2026-12-03T09:00:00+08:00' },
        end: { dateTime: '2026-12-03T10:00:00+08:00' },
      }, { id: 'cancelled', status: 'cancelled' }],
    });
  });
  const result = await f.request(calendarView);
  assert.equal(result.status, 200);
  assert.equal(result.response.headers.get('Cache-Control'), 'no-store');
  assert.equal(upstream.mock.callCount(), 3);
  assert.deepEqual(result.value.events, [{
    id: 'private',
    title: 'Busy',
    start: '2026-12-03T01:00:00.000Z',
    end: '2026-12-03T02:00:00.000Z',
    allDay: false,
  }, {
    id: 'all-day',
    title: 'Team leave',
    start: '2026-12-04',
    end: '2026-12-05',
    allDay: true,
  }]);
});

test('Microsoft calendar view normalizes Outlook events and rejects a foreign paging URL', async (t) => {
  const f = await fixture(t);
  await f.login();
  Object.assign(f.env, config, {
    CALENDAR_PROVIDER: 'microsoft',
    CALENDAR_MICROSOFT_TENANT_ID: '11111111-2222-3333-4444-555555555555',
  });
  let invalidPage = false;
  const upstream = t.mock.method(globalThis, 'fetch', async (target, options) => {
    const url = new URL(target);
    if (url.host === 'login.microsoftonline.com') {
      assert.equal(options.body.get('scope'), 'https://graph.microsoft.com/Calendars.ReadBasic');
      return Response.json({ access_token: 'fixture-access' });
    }
    assert.equal(url.host, 'graph.microsoft.com');
    assert.match(url.pathname, /\/me\/calendars\/[^/]+\/calendarView$/);
    assert.equal(options.headers.Prefer, 'outlook.timezone="UTC"');
    if (invalidPage) return Response.json({ value: [], '@odata.nextLink': 'https://example.test' });
    return Response.json({
      value: [{
        id: 'outlook-all-day',
        subject: 'Office closed',
        isAllDay: true,
        start: { dateTime: '2026-12-02T16:00:00.0000000', timeZone: 'UTC' },
        end: { dateTime: '2026-12-03T16:00:00.0000000', timeZone: 'UTC' },
      }],
    });
  });
  const result = await f.request(calendarView);
  assert.equal(result.status, 200);
  assert.deepEqual(result.value.events, [{
    id: 'outlook-all-day',
    title: 'Office closed',
    start: '2026-12-03',
    end: '2026-12-04',
    allDay: true,
  }]);
  invalidPage = true;
  assert.equal((await f.request(calendarView)).status, 502);
  assert.equal(upstream.mock.callCount(), 4);
});
