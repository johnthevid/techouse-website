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
  const launcher = page.locator('.office-side [data-ask-tip]');
  await launcher.click();
  const panel = page.locator('#staff-helper-panel');
  assert.equal(await launcher.getAttribute('aria-expanded'), 'true');
  await page.locator('#staff-helper-input').fill('How do I add a project?');
  await panel.getByRole('button', { name: 'Ask TIP' }).click();
  // TIP asks before starting a walkthrough, and stays on the current page until the user agrees.
  await panel.getByRole('heading', { name: 'Want me to show you, step by step?' }).waitFor();
  assert.match(page.url(), /#\/office$/);
  assert.equal(await page.locator('.staff-helper-highlight').count(), 0);
  await panel.getByRole('button', { name: 'Just list the steps' }).click();
  await panel.getByText('Click Add project to give your new project a place of its own.').waitFor();
  assert.match(page.url(), /#\/office$/);
  await panel.getByRole('button', { name: 'Show me on screen' }).click();
  // Navigation is a step of its own: TIP highlights the menu link and waits for the click.
  await panel.getByRole('heading', { name: 'Open Website' }).waitFor();
  assert.match(page.url(), /#\/office$/);
  await page.locator('.staff-helper-highlight').waitFor();
  await panel.getByRole('button', { name: 'Next step' }).click();
  await panel.getByText('Click the highlighted Website first.', { exact: false }).waitFor();
  assert.match(page.url(), /#\/office$/);
  await page.locator('.office-menu-nav [data-tab="website"]').click();
  await panel.getByRole('heading', { name: 'Open Projects' }).waitFor();
  await page.locator('.office-menu-nav a[href="#/office/projects"]').click();
  await page.waitForURL('**#/office/projects');
  await panel.getByRole('heading', { name: 'Start a separate project' }).waitFor();
  // Clicking the highlighted control moves the walkthrough on.
  await page.locator('[data-new-project]:visible').first().click();
  await panel.getByRole('heading', { name: 'Add project facts and photos' }).waitFor();
  for (const name of ['Next step', 'Finish guide'])
    await panel.getByRole('button', { name, exact: true }).click();
  await panel.getByRole('button', { name: 'Edit public contact details' }).click();
  await panel.getByRole('button', { name: 'Back to topics' }).click();
  await panel.getByRole('button', { name: 'Edit public contact details' }).click();
  await panel.getByRole('button', { name: 'Yes, show me' }).click();
  await page.locator('.office-menu-nav [data-tab="settings"]').click();
  await page.locator('#main a[href="#/office/contact"]').click();
  await page.waitForURL('**#/office/contact');
  assert.match(
    await page.locator('.staff-helper-highlight').evaluate((el) => getComputedStyle(el).boxShadow),
    /9999px/,
  );
  await panel.getByRole('heading', { name: 'Unlock the details' }).waitFor();
  await panel.getByRole('button', { name: 'Exit guide' }).click();
  // Search understands synonyms and the kind of task, including the failed searches from #10.
  for (const [question, heading] of [
    ['add product', 'Add a solar product'],
    ['How do I add a solar product?', 'Add a solar product'],
    ['delete a battery', 'Delete a solar product'],
    ['Can you delete this inquiry?', 'Delete an inquiry'],
  ]) {
    await page.locator('#staff-helper-input').fill(question);
    await panel.getByRole('button', { name: 'Ask TIP' }).click();
    await panel.locator('.staff-helper-step-label', { hasText: heading }).waitFor();
    await panel.getByRole('button', { name: 'Back to topics' }).click();
  }
  await page.locator('#staff-helper-input').fill('zebra crossing');
  await panel.getByRole('button', { name: 'Ask TIP' }).click();
  await panel.getByRole('status').getByText(/couldn’t match/).waitFor();
  await panel.getByRole('button', { name: /Show all \d+ guides/ }).click();
  assert.ok((await panel.locator('[data-guide]').count()) >= 18);
  await page.keyboard.press('Escape');
  assert(await panel.isHidden());
  assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
  assert(await launcher.evaluate((el) => el === document.activeElement));

  // The avatar follows the pointer only when motion is allowed.
  await launcher.click();
  const avatar = panel.locator('canvas');
  const pixels = () => avatar.evaluate((canvas) => canvas.toDataURL());
  const still = await pixels();
  await page.mouse.move(20, 100);
  await page.mouse.move(290, 160);
  assert.equal(await pixels(), still);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction((initial) =>
    document.querySelector('.staff-helper-avatar').toDataURL() !== initial, still);
  // Phones and upright tablets have no TIP; the menu there is a bottom bar.
  await page.setViewportSize({ width: 900, height: 768 });
  await page.locator('#staff-helper').waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await launcher.isVisible(), false);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.locator('#staff-helper').waitFor({ state: 'attached' });
  assert(await panel.isHidden());
  await page.goto(f.env.APP_ORIGIN + '/#/about');
  assert.equal(await page.locator('#staff-helper').count(), 0);
  assert.equal(writes, 0);
  assert.deepEqual(errors, []);
});
