import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const calculator = createRequire(import.meta.url)('../../site/solar-calculator.js');

test('solar calculator reproduces the sales workbook residential scenarios', () => {
  const { segment, scenarios } = calculator.calculate({ bill: 6000, rate: 16, offset: 80 });
  assert.equal(segment, 'residential');
  assert.deepEqual(
    scenarios.map((s) => s.id),
    ['day', 'partial', 'full'],
  );
  // Workbook "Day + 50% Night" column: 4 x 620 W, 6 kW hybrid, 5.12 kWh battery (L26/M26).
  const partial = scenarios[1];
  assert.equal(partial.panels, 4);
  assert.equal(partial.batteryKwh, 5.12);
  assert.deepEqual(
    partial.lines.map((l) => [l.qty, l.label, l.model]),
    [
      [4, '620 W TOPCon panels', 'QM210R THCD-620-66'],
      [1, '6 kW hybrid inverter', 'SWH6000L-S1-G2'],
      [1, '5.12 kWh battery', 'SWR5.12-L1-SW-SA'],
      [4, 'Mounting, cabling and protection', ''],
      [4, 'Installation (lot)', ''],
    ],
  );
  assert.ok(Math.abs(partial.generation - 267.84) < 0.01);
  // Savings stop at the share of the bill this setup targets: 40% day + half of 60% night.
  assert.ok(Math.abs(partial.savings - 4200) < 0.01);
  // Workbook "Day + Night" savings (F27): 5 x 0.62 kW x 4.5 h x PHP 16 x 30 x 0.8.
  assert.equal(scenarios[2].panels, 5);
  assert.ok(Math.abs(scenarios[2].savings - 5356.8) < 0.01);
  assert.ok(scenarios[2].batteryKwh >= 7.5);
  // Installation is shown as one lot but still counted per panel.
  const install = partial.lines.find((l) => l.item === 'Installation');
  assert.equal(install.shownQty, 1);
  assert.equal(install.qty, partial.panels);
  assert.equal(install.label, 'Installation (lot)');
});

test('solar calculator switches large systems to C&I equipment', () => {
  const { segment, scenarios } = calculator.calculate({
    bill: 250000,
    rate: 12,
    offset: 80,
    nightShare: 0, // workbook C&I inputs: Night % 0, Battery H 3
  });
  assert.equal(segment, 'commercial');
  // Workbook C&I "Day Only": 249 x 620 W with a 125 kW 380 V inverter (F40/G40).
  const day = scenarios[0];
  assert.equal(day.panels, 249);
  assert.equal(day.lines[1].item, '125kw Grid Tied 380V');
  assert.equal(day.lines[1].qty, 1);
  assert.equal(day.lines[1].model, 'SW0125KTL-T1-G2');
  // 154.38 kWp x 4.5 h x 30 days x 0.8, at PHP 12.
  assert.ok(Math.abs(day.savings - 200076.48) < 0.01);
  assert.equal(scenarios[1].batteryKwh >= 154 * 3, true);
});

test('solar calculator sizes batteries to after-sunset use', () => {
  // Residential: the day + night battery holds the night share of the targeted daily energy.
  const low = calculator.calculate({ bill: 6000, rate: 16, nightShare: 20 }).scenarios;
  const high = calculator.calculate({ bill: 6000, rate: 16, nightShare: 80 }).scenarios;
  assert.equal(high[0].batteryKwh, 0);
  assert.ok(high[0].kwp < low[0].kwp, 'daytime-only system shrinks as night use grows');
  assert.ok(high[2].batteryKwh > low[2].batteryKwh);
  // fullPv x night x PSH: 2.778 kWp x 0.8 x 4.5 = 10 kWh, met by one 10.49 kWh module.
  assert.equal(high[2].batteryKwh, 10.49);
  // C&I: the storage hours rise above 3 when night use needs more.
  const ci = calculator.calculate({ bill: 250000, rate: 12, nightShare: 90 });
  assert.equal(ci.nightShare, 90);
  assert.match(ci.scenarios[1].title, /4\.1-hour storage/);
  assert.ok(ci.scenarios[1].batteryKwh >= ci.fullPv * 4.05);
  assert.ok(ci.scenarios[0].kwp < ci.fullPv * 0.11);
});

test('property type decides the equipment range', () => {
  // A large home stays on residential and hybrid packages.
  const home = calculator.calculate({ bill: 80000, rate: 16, sector: 'Residential' });
  assert.equal(home.segment, 'residential');
  assert.match(home.scenarios[2].lines[1].item, /Hybrid Inverter$/);
  // A small business uses the workbook's Residential / SME model; a large one uses C&I.
  assert.equal(
    calculator.calculate({ bill: 8000, rate: 16, sector: 'Commercial' }).segment,
    'residential',
  );
  assert.equal(
    calculator.calculate({ bill: 80000, rate: 16, sector: 'Industrial' }).segment,
    'commercial',
  );
});

test('solar calculator equipment selection', () => {
  assert.deepEqual(
    calculator.pickBatteries(20).map((b) => [b.item, b.qty]),
    [
      ['16.07kwh Battery', 1],
      ['5.12kwh Battery', 1],
    ],
  );
  assert.equal(
    calculator.pickInverters(30, [{ item: '12kw Hybrid Inverter', kw: 12 }], 1.25)[0].qty,
    2,
  );
  assert.deepEqual(calculator.calculate({ bill: 0 }).scenarios, []);
});

test('the public calculator holds sizing and savings only', async () => {
  const source = await readFile(new URL('../../site/solar-calculator.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /pric(e|ing)|payback|tiers?\b/i);
  // Every standalone number the model needs has at most three digits.
  assert.doesNotMatch(source, /(?<![\w.-])\d(?:_?\d){3,}(?![\w-])/);
  assert.deepEqual(Object.keys(calculator).sort(), [
    'DEFAULTS',
    'PANELS',
    'calculate',
    'pickBatteries',
    'pickInverters',
  ]);
  for (const bill of [6000, 250000]) {
    const result = calculator.calculate({ bill });
    assert.deepEqual(Object.keys(result).sort(), [
      'demand',
      'fullPv',
      'nightShare',
      'scenarios',
      'segment',
    ]);
    for (const scenario of result.scenarios) {
      assert.deepEqual(Object.keys(scenario).sort(), [
        'batteryKwh',
        'generation',
        'id',
        'kwp',
        'lines',
        'panels',
        'savings',
        'summary',
        'title',
      ]);
      for (const line of scenario.lines)
        for (const key of Object.keys(line))
          assert.ok(['item', 'qty', 'shownQty', 'label', 'model', 'kw', 'kwh'].includes(key), key);
    }
  }
});

test('back-office electricity rate setting is validated', async () => {
  const { validateContent } = await import('../worker.mjs');
  const base = { text: {}, images: {}, projects: [], posts: [] };
  assert.deepEqual(
    validateContent({
      ...base,
      settings: { electricityRate: 15.551, electricityRateNote: 'Meralco, November 2026' },
    }).settings,
    { electricityRate: 15.551, electricityRateNote: 'Meralco, November 2026' },
  );
  assert.equal(validateContent(base).settings, undefined);
  for (const settings of [
    { electricityRate: 0 },
    { electricityRate: '15' },
    { electricityRate: 150 },
    { electricityRateNote: 'x'.repeat(121) },
    { other: 1 },
    [],
  ])
    assert.throws(() => validateContent({ ...base, settings }));
});
