import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('opening animation duration setting accepts 1 to 5 seconds in half steps', async () => {
  const { validateContent } = await import('../worker.mjs');
  const base = { text: {}, images: {}, projects: [], posts: [] };
  for (const introSeconds of [1, 2.5, 3.5, 5])
    assert.deepEqual(validateContent({ ...base, settings: { introSeconds } }).settings, {
      introSeconds,
    });
  for (const introSeconds of [0.5, 5.5, 2.25, '3', NaN, null])
    assert.throws(() => validateContent({ ...base, settings: { introSeconds } }));
});

test('the approved opening timing is the default and only the opening steps scale', async () => {
  const source = await readFile(new URL('../../site/experience.js', import.meta.url), 'utf8');
  const play = source.slice(source.indexOf('async function play()'), source.indexOf('play().catch'));
  // Five opening steps scale with the setting: 700 + 650 + 450 + 1750 = 3550 ms by default.
  assert.equal(play.match(/true,?\s*\)/g).length, 5);
  assert.match(source, /OPENING_MS = 3550/);
  const exit = source.slice(source.indexOf('const exit = async'), source.indexOf('skip.addEventListener'));
  assert.doesNotMatch(exit, /true\)/);
  const customizer = await readFile(new URL('../../site/customizer.js', import.meta.url), 'utf8');
  assert.match(customizer, /INTRO_DEFAULT = 3\.5/);
  assert.match(customizer, /name="introSeconds" type="range" min="1" max="5" step="0.5"/);
});
