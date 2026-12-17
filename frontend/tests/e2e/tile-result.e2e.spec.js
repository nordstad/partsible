import { test, expect } from '@playwright/test';
import path from 'node:path';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const base = {
  surface_width: 2400, surface_height: 1200, cutouts: [],
  tile: { width: 300, height: 600, allow_rotation: false },
  joint: { joint_width: 3, perimeter_gap: 0 },
  bond: { pattern: 'running', offset_fraction: 0.5 },
  min_edge_cut: 100, reuse_offcuts: true, waste_percent: 10, candidate_count: 5,
};
const inputs = {
  plain: base,
  openings: { ...base, cutouts: [{ x: 1000, y: 400, width: 300, height: 300, label: null }] },
  diagonal: { ...base, tile: { ...base.tile, allow_rotation: true }, bond: { pattern: 'diagonal', offset_fraction: 0.5 } },
};
const solutions = {};
test.beforeAll(async ({ request }) => {
  for (const [name, input] of Object.entries(inputs)) {
    // This endpoint only calculates; it never persists projects or diagrams.
    const response = await request.post(`${process.env.PLAYWRIGHT_API_URL || 'http://localhost:8002'}/api/tile-layout`, { data: input });
    expect(response.ok()).toBeTruthy();
    solutions[name] = await response.json();
  }
});

const setup = async (page, language, dark) => {
  const state = { calculations: [], writes: [], saved: null };
  await page.addInitScript(({ language, dark }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
    localStorage.setItem('auth_token', 'synthetic-result-test');
  }, { language, dark });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname.replace(/\/$/, '');
    if (pathname === '/api/tile-layout' && request.method() === 'POST') {
      const input = request.postDataJSON();
      const job = input.bond.pattern === 'diagonal' ? 'diagonal' : input.cutouts.length ? 'openings' : 'plain';
      expect(input).toMatchObject(inputs[job]);
      state.calculations.push(input);
      return route.fulfill({ json: solutions[job] });
    }
    if (pathname === '/api/tile-projects' && request.method() === 'POST') {
      state.saved = request.postDataJSON();
      return route.fulfill({ json: { ...state.saved, id: 'synthetic-tile-plan' } });
    }
    if (request.method() !== 'GET') {
      state.writes.push(pathname);
      return route.fulfill({ status: 409, json: { detail: 'Persistence is intercepted' } });
    }
    if (pathname.endsWith('/auth/me')) return route.fulfill({ json: { id: 'synthetic-user', email: 'test@example.invalid' } });
    if (pathname.endsWith('/auth/setup-status')) return route.fulfill({ json: { single_user: false, needs_setup: false } });
    if (pathname.endsWith('/settings')) return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK', default_vat_rate: 25, default_prices_include_vat: true } });
    if (pathname.endsWith('/project-groups')) return route.fulfill({ json: [{ id: 'synthetic-group', name: 'Synthetic project' }] });
    if (pathname.endsWith('/catalogue')) return route.fulfill({ json: { types: [], products: [], details: { species: [], treatment: [], grade: [], profile: [] } } });
    if (pathname.endsWith('/health')) return route.fulfill({ json: { version: '15.1.0' } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/tile-layout');
  return state;
};
const calculate = async (page, locale, job = 'plain') => {
  await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
  await page.locator('#tile-guard .fold-head').click();
  await page.locator('#tile-min-edge').fill('100');
  if (job === 'openings') {
    await page.getByRole('button', { name: locale.workflow.addOpening, exact: true }).click();
    for (const [index, value] of ['1000', '400', '300', '300'].entries()) await page.locator('#tile-openings input').nth(index).fill(value);
  }
  if (job === 'diagonal') {
    await page.locator('#tile-bond-diagonal').click();
    await page.locator('#tile-tile input[type=checkbox]').check();
  }
  await page.locator('.tile-readiness button[type=submit]').click();
  await expect(page.getByRole('heading', { name: locale.tileResultUi.title, exact: true })).toBeFocused();
};
const assertFit = async page => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  const metrics = await page.locator('.tile-diagram').evaluate(element => {
    const image = element.querySelector('img');
    const overlay = element.querySelector('svg');
    const r = image.getBoundingClientRect(), vb = overlay.viewBox.baseVal;
    return {
      fits: r.width <= element.clientWidth + 1,
      complete: Math.abs(r.width / r.height - vb.width / vb.height) < .02,
      scroll: [element, document.querySelector('.tile-cut-scroll')].some(el => ['auto', 'scroll'].includes(getComputedStyle(el).overflowY)),
    };
  });
  expect(metrics).toEqual({ fits: true, complete: true, scroll: false });
};
const assertTextContrast = async page => {
  const failures = await page.locator('.tile-result').evaluate(root => {
    const rgb = value => value.match(/[\d.]+/g)?.map(Number);
    const luminance = color => color.slice(0, 3).map(channel => {
      const value = channel / 255;
      return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    }).reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);
    return [...root.querySelectorAll('.plan-fact dt, .plan-fact dd, .tile-selected-name, .tile-comparison-note, .tile-candidate em, .tile-candidate-value, .tile-result-warning p, .tile-result-note p, .board-diagram-actions button')].flatMap(element => {
      if (!element.getClientRects().length) return [];
      const style = getComputedStyle(element), foreground = rgb(style.color);
      let background;
      for (let parent = element; parent; parent = parent.parentElement) {
        const color = rgb(getComputedStyle(parent).backgroundColor);
        if (color && (color.length === 3 || color[3] === 1)) { background = color; break; }
      }
      if (!background) throw new Error('Missing opaque contrast background');
      const a = luminance(foreground), b = luminance(background);
      const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      return ratio < 4.5 ? [{ text: element.textContent, ratio }] : [];
    });
  });
  expect(failures).toEqual([]);
};
const capture = async (page, testInfo, state, dark, width) => {
  if (!process.env.RESULT_CAPTURE_DIR || ![1440, 390, 320].includes(width)) return;
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: path.join(process.env.RESULT_CAPTURE_DIR, `implemented-tile-result-${state}-${dark ? 'night' : 'day'}-${width}.png`), fullPage: true, animations: 'disabled' });
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`Tile result: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const state = await setup(page, language, dark);
      await calculate(page, locale);
      const selector = page.getByRole('combobox', { name: locale.tileResultUi.selectedLayout });
      expect(await selector.inputValue()).toBe(String(solutions.plain.recommended_index));
      await expect(page.getByRole('button', { name: locale.tileResultUi.compare.replace('{{count}}', '5') })).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('.tile-result .plan-fact')).toHaveCount(5);
      await expect(page.locator('.tile-result .plan-answer-fig')).toHaveCount(0);
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        await assertFit(page);
        await assertTextContrast(page);
        await expect(page.locator('.tile-diagram img')).toBeVisible();
        if (language === 'en-GB') await capture(page, testInfo, 'plain', dark, width);
        await page.locator('.tile-compare-toggle').click();
        await expect(page.locator('.tile-candidate')).toHaveCount(5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        if (language === 'en-GB') await capture(page, testInfo, 'comparison', dark, width);
        await page.locator('.tile-candidate').nth(2).click();
        await expect(page.locator('.tile-candidate[aria-pressed=true]')).toHaveCount(1);
        await expect(page.locator('.tile-candidate').first()).toContainText(locale.tileResultUi.recommended);
        await expect(page.locator('.tile-selected-name')).not.toContainText(locale.tileResultUi.recommended);
        await expect(page.locator('.tile-result-warning')).toContainText('100');
        await assertTextContrast(page);
        expect(await selector.inputValue()).toBe('2');
        await page.locator('.tile-compare-toggle').click();
        await selector.selectOption('0');
      }
      // Existing input pricing remains the sole editor and must retain results.
      await page.getByRole('button', { name: locale.tileResultUi.addPrice, exact: true }).click();
      await expect(page.locator('#tile-unit-price')).toBeFocused();
      await page.locator('#tile-unit-price').fill('49.50');
      await page.locator('.plan-step-btn').nth(1).click();
      expect(state.calculations).toHaveLength(1);
      await expect(page.locator('.board-purchase-table tfoot')).toContainText('891,00');
      await expect(page.locator('.tile-purchase-note')).toContainText('25%');
      await assertFit(page);
      if (language === 'en-GB') await capture(page, testInfo, 'priced', dark, 320);
      const cutButton = page.locator('.tile-cut-list .tile-cut-action').first();
      await cutButton.focus();
      await expect(page.locator('.tile-diagram-targets .is-list-highlighted').first()).toBeVisible();
      await cutButton.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.locator('.tile-template .tile-diagram-legend')).toContainText(locale.tileResultUi.cutLine);
      const template = await page.locator('.tile-template img').getAttribute('src');
      const inspect = page.getByRole('button', { name: locale.workflow.viewFullDiagram });
      await inspect.click();
      await expect(page.locator('.diagram-inspection-scroll img')).toHaveAttribute('src', template);
      await page.keyboard.press('Escape');
      await expect(inspect).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(cutButton).toBeFocused();
      const cutShape = page.locator('.tile-diagram-targets [role=button]').first();
      await cutShape.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: locale.ui.showInCutList, exact: true }).click();
      await expect(page.locator('.tile-cut-list tr:focus')).toHaveCount(1);
      await expect(page.locator('.tile-cut-list tr.is-diagram-highlighted')).toHaveCount(1);
      await page.getByRole('button', { name: locale.boardResultUi.enlarge, exact: true }).click();
      await expect(page.getByRole('dialog').getByRole('img')).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: locale.boardResultUi.enlarge, exact: true })).toBeFocused();
      const downloadEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: locale.projectUi.downloadPng, exact: true }).click();
      const download = await downloadEvent;
      expect(download.suggestedFilename()).toMatch(/\.png$/);
      expect(await download.failure()).toBeNull();
      const bytes = await (await download.createReadStream()).toArray();
      expect(Buffer.concat(bytes).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      if (language === 'en-GB' && dark) {
        await page.evaluate(() => {
          window.originalCreateObjectURL = URL.createObjectURL;
          URL.createObjectURL = () => { throw new Error('Synthetic export failure'); };
        });
        await page.getByRole('button', { name: locale.projectUi.downloadPng, exact: true }).click();
        await expect(page.getByRole('alert')).toContainText(locale.ui.tilePngFailed);
        await expect(page.getByRole('button', { name: locale.projectUi.downloadPng, exact: true })).toBeEnabled();
        expect(await selector.inputValue()).toBe('0');
        await page.evaluate(() => { URL.createObjectURL = window.originalCreateObjectURL; });
      }
      expect(state.saved).toBeNull();
      expect(state.writes).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

for (const job of ['openings', 'diagonal']) {
  test(`Tile ${job}: real candidate changes preserve details and save data`, async ({ page }, testInfo) => {
    const state = await setup(page, 'en-GB', true);
    await calculate(page, en, job);
    const selector = page.getByRole('combobox', { name: en.tileResultUi.selectedLayout });
    if (job === 'openings') {
      const c = solutions.openings.candidates[0];
      await expect(page.locator('.board-plan-answer .plan-fact').nth(2).locator('dd')).toHaveText(String(c.cut_tile_count + c.notched_count));
      await expect(page.locator('.tile-result-note')).toContainText(String(c.notched_count));
    } else {
      await expect(page.locator('.tile-result-details')).toContainText(en.tileResultUi.notEvaluated);
      await expect(page.locator('.tile-result-details')).not.toContainText(en.tileResultUi.leftRightDifference);
    }
    await selector.selectOption('2');
    const selected = solutions[job].candidates[2];
    await expect(page.locator('.board-plan-answer .plan-fact').first().locator('dd')).toHaveText(String(selected.tiles_to_purchase_with_waste));
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await assertFit(page);
      await capture(page, testInfo, job, true, width);
    }
    // Save requests are fulfilled in-browser only; inspect unchanged selected data.
    await page.getByRole('button', { name: en.boardResultUi.enlarge, exact: true }).click();
    const original = await page.getByRole('dialog').getByRole('img').getAttribute('src');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: en.ui.nameAndSave, exact: true }).click();
    await page.locator('#tile-plan-name').fill('Synthetic selected layout');
    await page.locator('button[type=submit]').click();
    await expect.poll(() => state.saved).not.toBeNull();
    expect(state.saved.layout_result.tiles).toEqual(selected.tiles);
    expect(state.saved.layout_result.offset_x).toBe(selected.offset_x);
    expect(state.saved.layout_result.visualization).toBe(original);
    expect(state.saved.layout_result.piece_diagrams).toEqual(selected.piece_diagrams);
    expect(state.saved.options_data).toMatchObject({ min_edge_cut: 100, reuse_offcuts: true, waste_percent: 10, candidate_count: 5 });
    expect(state.writes).toEqual([]);
  });
}

test('opening pieces expose their actual notch templates and hover previews', async ({ page }, testInfo) => {
  const state = await setup(page, 'en-GB', true);
  await calculate(page, en, 'openings');
  const candidate = solutions.openings.candidates[solutions.openings.recommended_index];
  const notched = candidate.tiles.filter(tile => tile.kind === 'notched');
  // Portrait 300 × 600 tiles in running bond stagger vertically (along their
  // long side), which sets the piece counts; the purchase counts are unchanged.
  expect(notched).toHaveLength(3);
  expect(candidate.full_tile_count).toBe(4);
  expect(candidate.tiles).toHaveLength(24);
  expect(candidate.tiles_to_purchase).toBe(16);
  expect(candidate.tiles_to_purchase_with_waste).toBe(18);
  const diagramLetters = await page.locator('.tile-diagram img').evaluate(image => {
    const source = new TextDecoder().decode(Uint8Array.from(atob(image.src.split(',')[1]), char => char.charCodeAt(0)));
    const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
    return [...svg.querySelectorAll('text.tile-label[font-weight="bold"]')].map(text => text.textContent);
  });
  for (const tile of notched) expect(diagramLetters).toContain(tile.size_label);
  const opening = inputs.openings.cutouts[0];
  for (const layout of solutions.openings.candidates) {
    let coveredArea = 0;
    for (const tile of layout.tiles) {
      const width = Math.max(0, Math.min(tile.x + tile.width, opening.x + opening.width) - Math.max(tile.x, opening.x));
      const height = Math.max(0, Math.min(tile.y + tile.height, opening.y + opening.height) - Math.max(tile.y, opening.y));
      const openingArea = width * height;
      coveredArea += tile.width * tile.height - openingArea;
      if (openingArea > 0) {
        expect(tile.kind, `Piece ${tile.size_label} intersects the opening`).toBe('notched');
        expect(tile.notches.reduce((sum, [, , w, h]) => sum + w * h, 0)).toBeCloseTo(openingArea, 6);
      } else {
        expect(tile.notches).toEqual([]);
      }
    }
    expect(layout.coverage_area).toBeCloseTo(coveredArea, 6);
    expect(layout.efficiency).toBeCloseTo(coveredArea / (2400 * 1200 - 300 * 300), 10);
    expect(layout.tiles_to_purchase_with_waste).toBe(Math.ceil(layout.tiles_to_purchase * 1.1));
  }
  const full = page.locator('.tile-diagram-full').first();
  await full.hover();
  await expect(page.getByRole('tooltip')).toContainText('Full tile');
  for (const tile of notched) {
    expect(tile.notches.length).toBeGreaterThan(0);
    expect(candidate.piece_diagrams[tile.size_label]).toBeTruthy();
    const target = page.locator('.tile-diagram-targets').getByRole('button', { name: `View cut ${tile.size_label}`, exact: true });
    await expect(target, `Opening piece ${tile.size_label} must not be an inert full tile`).toHaveCount(1);
    await target.hover({ position: { x: 4, y: 4 } });
    await expect(page.getByRole('tooltip')).toContainText(`Cut ${tile.size_label}`);
    await page.screenshot({ path: testInfo.outputPath(`opening-hover-${tile.size_label}.png`), animations: 'disabled' });
    await target.click({ position: { x: 4, y: 4 } });
    const image = page.getByRole('dialog').getByRole('img');
    await expect(image).toHaveAttribute('src', candidate.piece_diagrams[tile.size_label]);
    expect(Buffer.from(candidate.piece_diagrams[tile.size_label].split(',')[1], 'base64').toString()).toContain('NOTCH');
    await image.screenshot({ path: testInfo.outputPath(`opening-template-${tile.size_label}.png`) });
    await page.keyboard.press('Escape');
  }
  expect(state.writes).toEqual([]);
});
