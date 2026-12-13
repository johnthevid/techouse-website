import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');
test('TIP is staff-only and guides current tasks without making writes', async (t) => {
  const f = await fixture(t);
  await f.login();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  const [name, value] = f.getCookie().split('=');
  await ctx.addCookies([{ name, value, url: f.env.APP_ORIGIN }]);
  let writes = 0;
  await ctx.route('**/*', async (route) => {
    const r = route.request();
    if (!r.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    if (new URL(r.url()).pathname.startsWith('/api/admin/') && !['GET', 'HEAD'].includes(r.method())) writes++;
    const res = await worker.fetch(
      new Request(r.url(), {
        method: r.method(),
        headers: await r.allHeaders(),
        ...(r.postDataBuffer() ? { body: r.postDataBuffer() } : {}),
      }),
      f.env,
    );
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: Buffer.from(await res.arrayBuffer()),
    });
  });
  const page = await ctx.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(f.env.APP_ORIGIN + '/#/about');
  assert.equal(await page.locator('#staff-helper').count(), 0);
  assert.equal(await page.getByRole('link', { name: 'Employee back office' }).count(), 0);
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office');
  const launcher = page.getByRole('button', { name: 'Open TIP staff helper' });
  await launcher.click();
  const panel = page.locator('#staff-helper-panel');
  assert.equal(await launcher.getAttribute('aria-expanded'), 'true');
  await page.locator('#staff-helper-input').fill('How do I add a project?');
  await page.getByRole('button', { name: 'Ask TIP' }).click();
  // TIP asks before starting a walkthrough, and stays on the current page until the user agrees.
  await panel.getByRole('heading', { name: 'Want me to show you, step by step?' }).waitFor();
  assert.match(page.url(), /#\/office$/);
  assert.equal(await page.locator('.staff-helper-highlight').count(), 0);
  await panel.getByRole('button', { name: 'Just list the steps' }).click();
  await panel.getByText('Click Add project to give your new project a place of its own.').waitFor();
  assert.match(page.url(), /#\/office$/);
  await panel.getByRole('button', { name: 'Show me on screen' }).click();
  await page.waitForURL('**#/office/projects');
  await page.locator('.staff-helper-highlight').waitFor();
  for (const name of ['Next step', 'Next step', 'Finish guide'])
    await panel.getByRole('button', { name, exact: true }).click();
  await panel.getByRole('button', { name: 'Edit public contact details' }).click();
  await panel.getByRole('button', { name: 'Back to topics' }).click();
  await panel.getByRole('button', { name: 'Edit public contact details' }).click();
  await panel.getByRole('button', { name: 'Yes, show me' }).click();
  await page.waitForURL('**#/office/contact');
  assert.match(
    await page.locator('.staff-helper-highlight').evaluate((el) => getComputedStyle(el).boxShadow),
    /9999px/,
  );
  await panel.getByRole('heading', { name: 'Update the public details' }).waitFor();
  await panel.getByRole('button', { name: 'Exit guide' }).click();
  await page.locator('#staff-helper-input').fill('Can you delete this inquiry?');
  await page.getByRole('button', { name: 'Ask TIP' }).click();
  await panel.getByRole('status').getByText(/couldn’t match/).waitFor();
  await page.keyboard.press('Escape');
  assert(await panel.isHidden());
  assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
  assert(await launcher.evaluate((el) => el === document.activeElement));

  const avatar = launcher.locator('canvas');
  const pixels = () => avatar.evaluate((canvas) => canvas.toDataURL());
  const still = await pixels();
  await page.mouse.move(20, 100);
  await page.mouse.move(290, 160);
  assert.equal(await pixels(), still);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction((initial) =>
    document.querySelector('.staff-helper-launcher canvas').toDataURL() !== initial, still);
  assert.equal(await launcher.evaluate((el) => getComputedStyle(el).borderTopWidth), '0px');
  assert.match(await avatar.evaluate((el) => getComputedStyle(el).filter), /drop-shadow/);
  await launcher.click();
  assert(await avatar.evaluate((el) => el.getAnimations().length > 0));
  await page.setViewportSize({ width: 1023, height: 768 });
  await page.locator('#staff-helper').waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await launcher.count(), 0);
  await page.setViewportSize({ width: 1024, height: 768 });
  await launcher.waitFor();
  assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
  await page.goto(f.env.APP_ORIGIN + '/#/about');
  assert.equal(await page.locator('#staff-helper').count(), 0);
  assert.equal(writes, 0);
  assert.deepEqual(errors, []);
});
