import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

let solution;
test.beforeAll(async ({ request }) => {
  // Calculation is non-persisting; every browser persistence request is intercepted.
  const response = await request.post(`${process.env.PLAYWRIGHT_API_URL || 'http://localhost:8002'}/api/tile-layout`, { data: {
    surface_width: 2400, surface_height: 1200, cutouts: [],
    tile: { width: 300, height: 600, allow_rotation: false },
    joint: { joint_width: 3, perimeter_gap: 0 },
    bond: { pattern: 'running', offset_fraction: 0.5 },
    min_edge_cut: null, waste_percent: 10, candidate_count: 5, reuse_offcuts: true,
  } });
  expect(response.ok()).toBe(true);
  solution = await response.json();
});

const intercept = async (page, language) => {
  const state = { writes: [], calculations: [], fail: false };
  await page.route('**/api/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && path === '/api/tile-layout') {
      state.calculations.push(request.postDataJSON());
      return state.fail
        ? route.fulfill({ status: 503, json: { detail: 'Synthetic calculation failure' } })
        : route.fulfill({ json: solution });
    }
    if (request.method() !== 'GET') {
      state.writes.push(path);
      return route.abort();
    }
    if (path.endsWith('/auth/setup-status')) return route.fulfill({ json: { single_user: true, needs_setup: false } });
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'synthetic-tile', email: 'test@example.invalid' } });
    if (path.includes('/settings')) return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK' } });
    return route.fulfill({ json: [] });
  });
  return state;
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    for (const width of [1440, 1024, 768, 390, 320]) {
      test(`tile input ${language} ${dark ? 'night' : 'day'} ${width}`, async ({ page }, testInfo) => {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const state = await intercept(page, language);
        await page.setViewportSize({ width, height: 1000 });
        await page.goto('/tile-layout');
        await expect(page.locator('#tile-width')).toBeVisible();
        await expect(page.locator('#language-select')).toHaveValue(language);
        if (dark) await page.getByRole('button', { name: locale.common.nightEdition }).click();
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('.plan-step-btn').first()).toContainText(locale.tileForm.enterDetails);
        await expect(page.locator('.plan-step-btn').first()).not.toContainText('—');
        for (const id of ['tile-surface-width', 'tile-surface-height', 'tile-width', 'tile-height']) {
          await expect(page.locator(`#${id}`)).toHaveValue('');
          await expect(page.locator(`#${id}`)).not.toHaveAttribute('aria-invalid');
        }
        if (language === 'en-GB' && [1440, 320].includes(width)) {
          await page.screenshot({ path: testInfo.outputPath('tile-input-empty.png'), fullPage: true, animations: 'disabled' });
        }
        await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
        await expect(page.locator('#tile-surface-width')).toHaveValue('2400');
        await expect(page.locator('#tile-height')).toHaveValue('600');
        await expect(page.locator('.plan-step-btn').first()).not.toContainText(locale.tileForm.enterDetails);
        const content = await page.locator('.cat-body').evaluate(element => {
          const box = element.getBoundingClientRect(), style = getComputedStyle(element);
          return { left: box.left + parseFloat(style.paddingLeft), right: box.right - parseFloat(style.paddingRight) };
        });
        for (const selector of ['.tile-planner', '.tile-planner .step-head', '#tile-surface', '#tile-openings', '#tile-tile', '#tile-joint', '#tile-pricing', '#tile-guard', '.tile-readiness']) {
          const box = await page.locator(selector).boundingBox();
          expect(Math.abs(box.x - content.left), `${selector} left alignment`).toBeLessThan(1);
          expect(Math.abs(box.x + box.width - content.right), `${selector} full content width`).toBeLessThan(1);
        }
        for (const [left, right] of [
          ['tile-surface-width', 'tile-surface-height'], ['tile-width', 'tile-height'], ['tile-joint-width', 'tile-perimeter'],
        ]) {
          const a = await page.locator(`#${left}`).boundingBox(), b = await page.locator(`#${right}`).boundingBox();
          expect(Math.abs(a.y - b.y)).toBeLessThan(1);
          expect(a.width).toBeGreaterThanOrEqual(100);
          expect(b.x).toBeGreaterThan(a.x + a.width);
        }
        await page.locator('#tile-surface-width').fill('20000');
        await page.locator('#tile-surface-height').fill('20000');
        await expect(page.locator('#tile-surface-width')).not.toHaveAttribute('aria-invalid');
        await expect(page.getByText(locale.tileForm.gapsHint, { exact: true })).toBeVisible();
        await expect(page.locator('#tile-rotation-hint')).toBeVisible();
        await expect(page.locator('#tile-bond')).toBeVisible();
        // The point of the gallery: every swatch is big enough to read the pattern.
        const swatch = await page.locator('#tile-bond-herringbone .bond-swatch').boundingBox();
        expect(swatch.width).toBeGreaterThanOrEqual(width <= 320 ? 90 : width <= 390 ? 120 : 180);
        const gallery = await page.locator('#tile-bond').boundingBox();
        expect(swatch.x + swatch.width).toBeLessThanOrEqual(gallery.x + gallery.width + 1);
        await page.locator('#tile-material').selectOption('custom');
        await page.locator('#custom-tile-material').fill('SyntheticVeryLongUnbrokenMaterialNameForInputReview');
        await expect(page.locator('#custom-tile-material')).toHaveAttribute('aria-required', 'true');

        const pricing = page.locator('#tile-pricing .fold-head');
        await pricing.focus();
        await page.keyboard.press('Enter');
        await page.locator('#tile-unit-price').fill('12.50');
        await expect(page.locator('#tile-unit-price')).toHaveClass(/is-optional/);
        await pricing.click();
        await expect(page.locator('#tile-unit-price')).toHaveCount(0);
        await pricing.click();
        await expect(page.locator('#tile-unit-price')).toHaveValue('12.50');
        await page.locator('#tile-guard .fold-head').click();
        await expect(page.locator('#tile-min-edge')).toHaveClass(/is-optional/);
        await expect(page.locator('#tile-waste')).toHaveAttribute('aria-required', 'true');
        await expect(page.locator('#tile-candidates')).toHaveAttribute('aria-required', 'true');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(await page.locator('.tile-planner').innerText()).not.toMatch(/(?:tileForm|sheetUi|boardUi)\./);
        const form = await page.locator('.tile-planner').boundingBox();
        const action = await page.locator('.tile-readiness .btn-order').boundingBox();
        expect(action.x + action.width).toBeLessThanOrEqual(form.x + form.width + 1);

        // Required emptiness is neutral until attempt; action remains operable.
        await page.locator('#tile-surface-width').fill('');
        await expect(page.locator('#tile-surface-width')).not.toHaveAttribute('aria-invalid');
        await expect(page.locator('.tile-readiness .btn-order')).toBeEnabled();
        await page.locator('.tile-readiness .btn-order').click();
        await expect(page.locator('#tile-surface-width')).toBeFocused();
        await expect(page.locator('#tile-surface-width')).toHaveAttribute('aria-invalid', 'true');
        await expect.poll(async () => {
          const field = await page.locator('#tile-surface-width').boundingBox();
          const rail = await page.locator('.plan-steps').boundingBox();
          return field.y - rail.y - rail.height;
        }).toBeGreaterThanOrEqual(0);
        expect(state.calculations).toEqual([]);
        if (language === 'en-GB' && [1440, 320].includes(width)) {
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          await page.screenshot({ path: testInfo.outputPath('tile-input-validation.png'), fullPage: true, animations: 'disabled' });
        }
        expect(state.writes).toEqual([]);
        expect(errors).toEqual([]);
      });
    }
  }
}

for (const width of [1440, 320]) {
  test(`tile correction and calculation handoff ${width}`, async ({ page }, testInfo) => {
    const state = await intercept(page, 'en-GB');
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/tile-layout');
    await page.locator('#tile-width').waitFor();
    await page.getByRole('button', { name: en.workflow.tryExample, exact: true }).click();
    await page.getByRole('button', { name: en.workflow.addOpening, exact: true }).click();
    await expect(page.getByRole('group', { name: 'Opening 1' }).getByRole('combobox')).toBeFocused();
    await page.getByRole('button', { name: en.workflow.addOpening, exact: true }).click();
    const second = page.getByRole('group', { name: 'Opening 2' });
    await expect(second.getByRole('combobox')).toBeFocused();
    await second.getByRole('button', { name: en.common.remove }).click();
    await expect(page.getByRole('group', { name: 'Opening 1' }).getByRole('combobox')).toBeFocused();
    const opening = page.locator('#tile-openings input');
    await expect(opening.first()).not.toHaveAttribute('aria-invalid');
    await page.locator('.tile-readiness .btn-order').click();
    await expect(opening.first()).toBeFocused();
    for (const [index, value] of ['100abc', '0', '100', '100'].entries()) await opening.nth(index).fill(value);
    await expect(opening.first()).toHaveAttribute('aria-invalid', 'true');
    await page.locator('.tile-readiness .btn-order').click();
    expect(state.calculations).toEqual([]);
    await page.getByRole('button', { name: en.common.remove, exact: true }).click();
    await expect(page.getByRole('button', { name: en.workflow.addOpening, exact: true })).toBeFocused();
    await page.locator('#tile-guard .fold-head').click();
    await page.locator('#tile-waste').fill('');
    await page.locator('#tile-guard .fold-head').click();
    await page.locator('.tile-readiness .btn-order').click();
    await expect(page.locator('#tile-waste')).toBeFocused();
    await page.locator('#tile-waste').fill('10');
    await page.locator('#tile-guard .fold-head').click();
    state.fail = true;
    await page.locator('.tile-readiness .btn-order').click();
    await expect(page.getByTestId('api-error').getByRole('heading')).toBeFocused();
    await expect(page.locator('#tile-width')).toHaveValue('300');
    state.fail = false;
    await page.locator('.tile-readiness .btn-order').click();
    await expect(page.getByRole('heading', { name: en.tileResultUi.title })).toBeFocused();
    expect(state.calculations).toHaveLength(2);
    expect(state.calculations[1]).toMatchObject({
      surface_width: 2400, surface_height: 1200, cutouts: [],
      tile: { width: 300, height: 600, allow_rotation: false },
      joint: { joint_width: 3, perimeter_gap: 0 },
      bond: { pattern: 'running', offset_fraction: 0.5 },
      min_edge_cut: null, candidate_count: 5, waste_percent: 10, reuse_offcuts: true,
    });
    await expect(page.locator('.tile-candidates')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('unchanged-layout-handoff.png'), fullPage: true, animations: 'disabled' });
    expect(state.writes).toEqual([]);
  });
}

for (const pattern of ['basketweave', 'chevron']) {
  test(`tile ${pattern} is chosen from the gallery and sent to the calculation`, async ({ page }) => {
    const state = await intercept(page, 'en-GB');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/tile-layout');
    await page.locator('#tile-width').waitFor();
    await page.getByRole('button', { name: en.workflow.tryExample, exact: true }).click();
    await page.locator(`#tile-bond-${pattern}`).click();
    await expect(page.locator(`#tile-bond-${pattern}`)).toBeChecked();
    await page.locator('.tile-readiness .btn-order').click();
    await expect(page.getByRole('heading', { name: en.tileResultUi.title })).toBeFocused();
    expect(state.calculations.at(-1).bond.pattern).toBe(pattern);
    expect(state.writes).toEqual([]);
  });
}

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const [kind, material, perimeter, surfaceWidth] of [['floor', 'laminate', '10', '4200'], ['ceiling', 'ceiling_panel', '0', '3600']]) {
    test(`tile ${kind} surface in ${language} adapts the form and sends the same calculation`, async ({ page }) => {
      const state = await intercept(page, language);
      await page.setViewportSize({ width: 390, height: 1000 });
      await page.goto('/tile-layout');
      await expect(page.locator('#language-select')).toHaveValue(language);
      await page.getByRole('radio', { name: locale.tileSurface[kind], exact: true }).click();
      await expect(page.getByRole('radio', { name: locale.tileSurface[kind], exact: true })).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByLabel(new RegExp(`^${locale.tileSurface.length}`))).toBeVisible();
      await expect(page.locator('#tile-material')).toHaveValue(material);
      await expect(page.locator('#tile-perimeter')).toHaveValue(perimeter);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
      await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
      await expect(page.locator('#tile-surface-width')).toHaveValue(surfaceWidth);
      await page.getByRole('button', { name: locale.workflow.solveLayout, exact: true }).click();
      await expect.poll(() => state.calculations.length).toBe(1);
      expect(state.calculations[0]).not.toHaveProperty('kind');
      expect(state.calculations[0].surface_width).toBe(Number(surfaceWidth));
      expect(state.writes).toEqual([]);
    });
  }
}
