import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';
import { single, mixed } from './fixtures/sheetPlan.js';

const setup = async (page, language, result) => {
  const writes = [];
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && path === '/api/sheet-optimization') return route.fulfill({ json: result });
    if (request.method() !== 'GET') { writes.push(path); return route.abort(); }
    if (path.endsWith('/auth/setup-status')) return route.fulfill({ json: { single_user: true, needs_setup: false } });
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'synthetic-sheet-review', email: 'test@example.invalid' } });
    if (path.includes('/settings')) return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK' } });
    if (path.includes('/catalogue')) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: [] });
  });
  return writes;
};
const ready = async (page, language, locale, dark) => {
  await page.goto('/sheet-cutting');
  await expect(page.locator('#language-select')).toHaveValue(language);
  if (dark) await page.getByRole('button', { name: locale.common.nightEdition }).click();
};
const settle = async page => page.evaluate(async () => {
  await document.fonts.ready;
  document.getAnimations().forEach(animation => animation.finish());
});

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    for (const width of [1440, 1024, 768, 390, 320]) {
      test(`live sheet plan ${language} ${dark ? 'night' : 'day'} ${width}`, async ({ page }, testInfo) => {
        const writes = await setup(page, language, single);
        await page.setViewportSize({ width, height: 1100 });
        await ready(page, language, locale, dark);
        await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
        await page.locator('button.btn-order[type=submit]').click();
        await expect(page.getByRole('heading', { name: locale.sheetResultUi.title })).toBeVisible();
        await settle(page);
        await expect(page.locator('.plan-facts .plan-fact')).toHaveCount(4);
        await expect(page.locator('.plan-material-summary')).toContainText(locale.sheetStock.unspecified);
        const image = page.locator('.sheet-layout svg');
        await expect(image).toBeVisible();
        await expect(image.locator('g[opacity]')).toHaveCount(8);
        const firstGroup = page.locator('.sheet-key button').first();
        await firstGroup.click();
        await expect(firstGroup).toHaveAttribute('aria-pressed', 'true');
        await expect(image.locator('g[opacity="0.26"]').first()).toBeVisible();
        await firstGroup.click();
        await page.mouse.move(0, 0);
        await expect(image.locator('g[opacity="1"]')).toHaveCount(8);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const box = await image.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        if (language === 'en-GB' && [1440, 390].includes(width)) {
          await page.screenshot({ path: testInfo.outputPath('live-sheet-plan.png'), fullPage: true });
        }
        await page.getByText(locale.sheetResultUi.textPlacements, { exact: true }).click();
        await expect(page.locator('.sheet-text-placements tbody tr')).toHaveCount(8);
        await page.getByRole('button', { name: locale.boardResultUi.enlarge, exact: true }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: locale.boardResultUi.enlarge, exact: true })).toBeFocused();
        await page.getByRole('button', { name: locale.ui.addStockPrices, exact: true }).click();
        await expect(page.locator('#sheet-price-sheet_1')).toBeFocused();
        expect(writes).toEqual([]);
      });
    }

    test(`mixed sheet plan and combined PNG ${language} ${dark ? 'night' : 'day'}`, async ({ page }, testInfo) => {
      const writes = await setup(page, language, mixed);
      await ready(page, language, locale, dark);
      await page.getByLabel(locale.accessibilityUi.partWidth.replace('{{item}}', '1'), { exact: true }).fill('900');
      await page.getByLabel(locale.accessibilityUi.partHeight.replace('{{item}}', '1'), { exact: true }).fill('1100');
      await page.getByLabel(locale.ui.quantityAria.replace('{{item}}', '1'), { exact: true }).fill('3');
      await page.getByRole('button', { name: locale.sheetStock.addSize, exact: true }).click();
      await page.locator('#sheet-width-sheet_2').fill('1000');
      await page.locator('#sheet-height-sheet_2').fill('1200');
      await page.getByRole('button', { name: new RegExp(locale.sheetStock.pricesTitle) }).click();
      await page.locator('#sheet-price-sheet_1').fill('500');
      await page.locator('#sheet-price-sheet_2').fill('350');
      await page.getByRole('radio', { name: new RegExp(locale.ui.leastMoney) }).check();
      await page.locator('button.btn-order[type=submit]').click();
      await expect(page.getByRole('heading', { name: locale.sheetResultUi.title })).toBeVisible();
      await expect(page.locator('.sheet-purchase tbody tr')).toHaveCount(2);
      await expect(page.locator('.sheet-purchase-total')).toContainText('850');
      await page.getByRole('button', { name: locale.workflow.nextSheet, exact: true }).click();
      await expect(page.locator('.sheet-plan-paper-head')).toContainText(/1\s?000 × 1\s?200/);
      const downloadPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: locale.sheetResultUi.downloadPng, exact: true }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.png$/);
      await download.saveAs(testInfo.outputPath('all-sheets.png'));
      await expect(page.getByRole('button', { name: locale.sheetResultUi.downloadPng, exact: true })).toBeEnabled();
      expect(writes).toEqual([]);
    });
  }
}

for (const width of [1440, 320]) {
  test(`named material and long source names ${width}`, async ({ page }, testInfo) => {
    await setup(page, 'en-GB', single);
    await page.setViewportSize({ width, height: 1100 });
    await ready(page, 'en-GB', en, true);
    const name = 'SyntheticVeryLongUnbrokenMaterialDescriptionToVerifyWrappingAndTruthfulIdentity';
    const material = page.getByRole('combobox', { name: 'Material', exact: true });
    await material.fill(name);
    await page.getByRole('option', { name: new RegExp(name) }).click();
    await page.getByRole('button', { name: /Material details/ }).click();
    await page.getByLabel(/^Species/).fill('Birch');
    await page.getByLabel(/^Grade/).fill('BB/BB');
    await page.getByLabel(/^Finish \/ treatment/).fill('Unfinished');
    await page.locator('#sheet-thickness').fill('18');
    await page.getByRole('button', { name: en.workflow.tryExample, exact: true }).click();
    const partName = 'SyntheticUnbrokenShelfPartName'.repeat(5);
    await page.locator('.parts-table input[type=text]').first().fill(partName);
    await page.locator('button.btn-order[type=submit]').click();
    await expect(page.locator('.plan-material-summary')).toHaveText(`${name} · 18 mm`);
    await expect(page.locator('.sheet-result-material-details')).toContainText('BB/BB');
    await settle(page);
    await page.getByText(en.sheetResultUi.textPlacements, { exact: true }).click();
    await expect(page.locator('.sheet-text-placements tbody')).toContainText(partName);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('long-material-sheet-plan.png'), fullPage: true });
  });
}
