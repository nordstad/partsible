import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const options = {
  available_sheet_formats: [
    { id: 'sheet_1', width: 1200, height: 2500, price_per_sheet: 500 },
    { id: 'sheet_2', width: 1000, height: 1200, price_per_sheet: 350 },
  ],
  optimization_goal: 'cost',
  pricing: { currency: 'SEK', vat_rate: 25, prices_include_vat: true },
};
let solution;
test.beforeAll(async ({ request }) => {
  const response = await request.post(`${process.env.PLAYWRIGHT_API_URL || 'http://localhost:8002'}/api/sheet-optimization`, { data: {
    ...options, parts: { part_1: { width: 900, height: 1100, quantity: 3 } },
    kerf_width: 3, material_type: '', allow_rotation: true,
  } });
  expect(response.ok()).toBeTruthy();
  solution = await response.json();
  expect(solution.total_cost).toBe(850);
});

const intercept = async (page, language) => {
  const writes = [];
  let saved;
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && path === '/api/sheet-optimization') {
      const body = request.postDataJSON();
      expect(body).toMatchObject({ ...options, material_type: '' });
      return route.fulfill({ json: solution });
    }
    if (request.method() === 'POST' && path === '/api/project-groups/') {
      writes.push(path);
      return route.fulfill({ json: { id: 'synthetic-group', name: 'Synthetic plan' } });
    }
    if (request.method() === 'POST' && path === '/api/sheet-projects/') {
      writes.push(path);
      saved = { ...request.postDataJSON(), id: 'synthetic-plan', updated_at: '2026-11-29T00:00:00Z' };
      expect(saved.sheet_width).toBeNull();
      expect(saved.sheet_height).toBeNull();
      expect(saved.stock_options).toEqual(options);
      return route.fulfill({ json: saved });
    }
    if (request.method() !== 'GET') throw new Error(`Unexpected write: ${path}`);
    if (path.endsWith('/auth/setup-status')) return route.fulfill({ json: { single_user: true, needs_setup: false } });
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'synthetic-sheet', email: 'test@example.invalid' } });
    if (path.includes('/settings')) return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK' } });
    if (path.endsWith('/sheet-projects/synthetic-plan')) return route.fulfill({ json: saved });
    if (path.includes('/catalogue')) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: [] });
  });
  return writes;
};

for (const width of [1440, 390]) {
  test(`selected sheet material and optional details ${width}`, async ({ page }, testInfo) => {
    await intercept(page, 'en-GB');
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/sheet-cutting');
    const material = page.getByRole('combobox', { name: 'Material', exact: true });
    await material.fill('Birch-faced plywood');
    await page.getByRole('option', { name: /Birch-faced plywood/ }).click();
    await expect(page.getByRole('heading', { name: 'Birch-faced plywood · 10 mm' })).toBeVisible();
    await page.getByRole('button', { name: /Material details/ }).click();
    await page.getByLabel(/^Species/).fill('Birch');
    await page.getByLabel(/^Grade/).fill('BB/BB');
    await page.getByLabel(/^Finish \/ treatment/).fill('Unfinished');
    await page.locator('#sheet-thickness').fill('18');
    await expect(page.getByRole('heading', { name: 'Birch-faced plywood · 18 mm' })).toBeVisible();
    await expect(page.locator('.sheet-material-selected p')).toContainText('BB/BB');
    await expect(page.getByLabel('Add standard size…')).toHaveCount(0);
    await page.getByRole('button', { name: 'Change material', exact: true }).click();
    await material.press('Escape');
    await expect(page.getByRole('button', { name: 'Change material', exact: true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: testInfo.outputPath('sheet-selected-material.png'), fullPage: true, animations: 'disabled' });
  });
}

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    for (const width of [1440, 1024, 768, 390, 320]) {
      test(`sheet stock layout ${language} ${dark ? 'night' : 'day'} ${width}`, async ({ page }, testInfo) => {
        const writes = await intercept(page, language);
        await page.setViewportSize({ width, height: 1000 });
        await page.goto('/sheet-cutting');
        await expect(page.locator('#language-select')).toHaveValue(language);
        if (dark) await page.getByRole('button', { name: locale.common.nightEdition }).click();
        await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
        await page.getByRole('button', { name: locale.sheetStock.addSize, exact: true }).click();
        await page.locator('#sheet-width-sheet_2').fill('1000');
        await page.locator('#sheet-height-sheet_2').fill('1200');
        await page.locator('.parts-table input[type=text]').first().fill('SyntheticVeryLongUnbrokenMaterialDescriptionToVerifyNamesRemainReadable');
        await page.getByRole('button', { name: new RegExp(locale.sheetStock.pricesTitle) }).click();
        await expect(page.locator('#sheet-price-sheet_2')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.evaluate(() => document.fonts.ready);
        const thicknessBox = await page.locator('#sheet-thickness').boundingBox();
        const kerfBox = await page.locator('#sheet-kerf').boundingBox();
        expect(Math.abs(thicknessBox.y - kerfBox.y)).toBeLessThan(1);
        if (language === 'sv-SE' && dark && width === 1440) {
          await page.locator('.sheet-cut-settings').screenshot({ path: testInfo.outputPath('aligned-settings.png') });
        }
        await expect.poll(() => page.locator('.sheet-part-dimension').first().evaluate(input => {
          const style = getComputedStyle(input);
          return input.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
            - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
        })).toBeGreaterThanOrEqual(36);
        for (const selector of ['#sheet-width-sheet_1', '#sheet-height-sheet_2', '#sheet-price-sheet_2']) {
          const box = await page.locator(selector).boundingBox();
          expect(box.width).toBeGreaterThan(55);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
        if (language === 'en-GB' && [1440, 390].includes(width)) {
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          await page.screenshot({ path: testInfo.outputPath('sheet-input.png'), fullPage: true, animations: 'disabled' });
        }
        expect(writes).toEqual([]);
      });
    }

    test(`mixed purchase save/load ${language} ${dark ? 'night' : 'day'}`, async ({ page }, testInfo) => {
      await page.addInitScript(() => {
        window.__printCalls = 0;
        const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
        Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
          ...descriptor, get() {
            const frame = descriptor.get.call(this);
            if (frame) frame.print = () => { window.__printCalls += 1; };
            return frame;
          },
        });
      });
      const writes = await intercept(page, language);
      await page.goto('/sheet-cutting');
      await expect(page.locator('#language-select')).toHaveValue(language);
      if (dark) await page.getByRole('button', { name: locale.common.nightEdition }).click();
      await page.getByLabel(locale.accessibilityUi.partWidth.replace('{{item}}', '1'), { exact: true }).fill('900');
      await page.getByLabel(locale.accessibilityUi.partHeight.replace('{{item}}', '1'), { exact: true }).fill('1100');
      await page.getByLabel(locale.ui.quantityAria.replace('{{item}}', '1'), { exact: true }).fill('3');
      await page.getByRole('button', { name: locale.sheetStock.addSize, exact: true }).click();
      await page.locator('#sheet-width-sheet_2').fill('1000');
      await page.locator('#sheet-height-sheet_2').fill('1200');
      await page.getByRole('button', { name: new RegExp(locale.sheetStock.pricesTitle) }).click();
      await page.getByRole('radio', { name: new RegExp(locale.ui.leastMoney) }).check();
      await page.locator('button.btn-order[type=submit]').click();
      await expect(page.locator('#sheet-price-sheet_1')).toBeFocused();
      await page.locator('#sheet-price-sheet_1').fill('500');
      await page.locator('#sheet-price-sheet_2').fill('350');
      await page.locator('button.btn-order[type=submit]').click();
      await expect(page.getByRole('heading', { name: locale.sheetResultUi.title })).toBeVisible();
      await expect(page.locator('.sheet-purchase tbody tr')).toHaveCount(2);
      await expect(page.locator('.sheet-purchase-total')).toContainText('850');
      await expect(page.locator('.plan-material-summary')).toContainText(locale.sheetStock.unspecified);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({ path: testInfo.outputPath('sheet-result.png'), fullPage: true, animations: 'disabled' });
      await page.getByRole('button', { name: locale.ui.nameAndSave, exact: true }).click();
      await page.locator('#plan-name').fill('Synthetic plan');
      await page.locator('button.btn-order[type=submit]').click();
      await expect(page.getByRole('heading', { name: locale.boardSaveUi.savedTitle })).toBeFocused();
      await page.getByRole('link', { name: locale.projectUi.openPlan }).click();
      await expect(page.getByRole('heading', { name: 'Synthetic plan', exact: true })).toBeVisible();
      await expect(page.locator('.sheet-purchase-total')).toContainText('850');
      await page.getByRole('button', { name: locale.projectUi.printOne, exact: true }).click();
      await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(1);
      const print = page.frameLocator('iframe[aria-hidden="true"]');
      await expect(print.locator('.sheet-purchase tbody tr')).toHaveCount(2);
      await expect(print.locator('.sheet-purchase-total')).toContainText('850');
      await expect(print.locator('.sheet-plan-sheet')).toHaveCount(2);
      expect(writes).toEqual(['/api/project-groups/', '/api/sheet-projects/']);
    });
  }
}
