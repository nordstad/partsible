import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

// Synthetic backend-solver response, using the real SVG generator. No saved data.
const fixture = JSON.parse(readFileSync(new URL('./board-result.fixture.json', import.meta.url), 'utf8'));
const setup = async (page, language, dark, response = fixture) => {
  const mutations = [];
  await page.addInitScript(({ language, dark }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
    localStorage.setItem('auth_token', 'result-test');
  }, { language, dark });
  await page.route('**/api/**', route => {
    const request = route.request();
    const url = new URL(request.url()).pathname.replace(/\/$/, '');
    if (request.method() !== 'GET') {
      if (url.endsWith('/settings')) return route.fulfill({ json: {} });
      if (url.endsWith('/cutting-plans')) return route.fulfill({ json: {
        ...response, cost_analysis: request.postDataJSON().cost_analysis?.enabled ? response.cost_analysis : null,
      } });
      mutations.push(url);
      return route.fulfill({ status: 503, json: {} });
    }
    if (url.endsWith('/auth/setup-status')) return route.fulfill({ json: { needs_setup: false, single_user: false } });
    if (url.endsWith('/auth/me')) return route.fulfill({ json: { id: 'result-test', email: 'result@example.test', is_admin: true } });
    if (url.endsWith('/settings')) return route.fulfill({ json: { default_currency: 'NOK', catalogue_country: 'NO' } });
    if (url.endsWith('/catalogue')) return route.fulfill({ json: { country: 'NO', types: [], products: [], details: { species: [], treatment: [], grade: [], profile: [] } } });
    if (url.endsWith('/health')) return route.fulfill({ json: { version: '15.1.0' } });
    return route.fulfill({ json: [] });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/cutting');
  await page.locator('#board-thickness').fill('45');
  await page.locator('#board-width').fill('95');
  return mutations;
};

const fillJob = async (page, locale) => {
  for (const [index, length, quantity, name] of [
    [0, 1200, 4, 'Long rails'], [1, 800, 4, 'Shelf sides'], [2, 450, 6, 'Short rails'],
  ]) {
    if (index) await page.getByRole('button', { name: locale.workflow.addPart, exact: true }).click();
    await page.locator(`#length-${index}`).fill(String(length));
    await page.locator(`#quantity-${index}`).fill(String(quantity));
    await page.locator('.parts-table input[type=text]').nth(index).fill(name);
  }
  for (const [index, length] of [2400, 3000, 3600, 4200].entries()) {
    await page.locator('#board-stock input[type=number]').nth(index).fill(String(length));
  }
  await page.locator('.btn-order').click();
  await expect(page.locator('.board-result')).toBeVisible();
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`board result: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      const mutations = await setup(page, language, dark);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await fillJob(page, locale);
      const capture = async (state, width) => {
        if (language !== 'nb-NO' || ![1440, 390, 320].includes(width)) return;
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        const name = `implemented-board-result-${state}-${dark ? 'night' : 'day'}-${width}.png`;
        await page.screenshot({ path: process.env.RESULT_CAPTURE_DIR ? path.join(process.env.RESULT_CAPTURE_DIR, name) : testInfo.outputPath(name), fullPage: true, animations: 'disabled' });
      };
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        expect(await page.locator('#cutlist-image').evaluate(img => img.getBoundingClientRect().width <= img.parentElement.clientWidth)).toBe(true);
        await expect(page.locator('.board-plan-answer .plan-fact')).toHaveCount(5);
        await expect(page.getByRole('table')).toHaveCount(1);
        await capture('plain', width);
      }
      const source = await page.locator('#cutlist-image').getAttribute('src');
      const svg = Buffer.from(source.split(',')[1], 'base64').toString();
      expect(svg).toContain(`${locale.ui.offcut} 144 mm`);
      expect(svg).toContain('Short rails');
      expect(svg).toContain('data:font/woff2;base64,');
      expect(svg).toContain('vector-effect="non-scaling-stroke"');
      const namesFit = await page.evaluate(async source => {
        const xml = new DOMParser().parseFromString(atob(source.split(',')[1]), 'image/svg+xml');
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-10000px;top:-10000px;opacity:0;pointer-events:none';
        host.append(document.importNode(xml.documentElement, true));
        document.body.append(host);
        await document.fonts.ready;
        const fits = [...host.querySelectorAll('.part-name')].every(name => {
          const cell = name.previousElementSibling.previousElementSibling;
          const box = name.getBBox();
          return box.x >= Number(cell.getAttribute('x')) && box.x + box.width <= Number(cell.getAttribute('x')) + Number(cell.getAttribute('width'));
        });
        host.remove();
        return fits;
      }, source);
      expect(namesFit).toBe(true);
      const enlarge = page.getByRole('button', { name: locale.ui.enlargeBoardDiagram });
      await enlarge.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await page.locator('.diagram-inspection-scroll img').getAttribute('src')).toBe(source);
      await page.keyboard.press('Escape');
      await expect(enlarge).toBeFocused();
      await page.locator('.board-text-cuts summary').click();
      await expect(page.locator('.board-named-parts')).toContainText('Short rails');
      await expect(page.locator('.board-cut-schedule')).toContainText('1 200 + 1 200 + 450 mm');
      await page.locator('.board-text-cuts summary').click();
      const downloadEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: locale.projectUi.downloadPng }).click();
      const download = await downloadEvent;
      expect(download.suggestedFilename()).toMatch(/\.png$/);
      const png = readFileSync(await download.path());
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.readUInt32BE(16)).toBe(2000);
      await page.getByRole('button', { name: locale.ui.addStockPrices }).click();
      await expect(page.locator('#board-pricing .fold-head')).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#board-price-2400')).toBeFocused();
      for (const input of await page.locator('#board-pricing .stock-price-input').all()) await input.fill('40');
      await page.locator('.btn-order').click();
      await expect(page.locator('.board-purchase-table.is-priced')).toBeVisible();
      await expect(page.locator('.board-purchase-table tfoot')).toContainText('456.00 NOK');
      await expect(page.locator('.board-plan-answer .plan-fact')).toHaveCount(5);
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        expect(await page.locator('.board-purchase-table').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await expect(page.getByRole('table')).toHaveCount(1);
        await capture('priced', width);
      }
      await page.getByRole('button', { name: locale.boardResultUi.costDetails, exact: true }).click();
      await expect(page.locator('.board-cost-facts')).toBeVisible();
      await expect(page.getByRole('table')).toHaveCount(1);
      await capture('costs', 320);
      await page.getByRole('button', { name: locale.ui.nameAndSave, exact: true }).click();
      await expect(page.getByRole('heading', { name: locale.workflow.saveThisPlan })).toBeVisible();
      expect(mutations).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('full long names remain readable and large prices scroll locally, not the page', async ({ page }) => {
  const response = structuredClone(fixture);
  response.cost_analysis.total_cost = 456000000;
  response.cost_analysis.cost_per_board_type = { 2400: 96000000, 3000: 360000000 };
  await setup(page, 'en-GB', true, response);
  await fillJob(page, en);
  await page.getByRole('button', { name: en.ui.changeParts, exact: true }).click();
  const longName = 'VeryLongUnbrokenPartName'.repeat(10);
  await page.locator('.parts-table input[type=text]').nth(2).fill(longName);
  await page.locator('.btn-order').click();
  await page.setViewportSize({ width: 320, height: 1000 });
  await page.locator('.board-text-cuts summary').click();
  await expect(page.locator('.board-named-parts')).toContainText(longName);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.getByRole('button', { name: en.ui.addStockPrices }).click();
  for (const input of await page.locator('#board-pricing .stock-price-input').all()) await input.fill('40000000');
  await page.locator('.btn-order').click();
  await expect(page.locator('.board-purchase-table.is-priced')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await expect(page.locator('.board-purchase-scroll')).toHaveAttribute('tabindex', '0');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('#language-select').selectOption('nb-NO');
  await expect(page.locator('#board-diagram-title')).toHaveText(nb.boardResultUi.cutLayout);
  const source = await page.locator('#cutlist-image').getAttribute('src');
  expect(Buffer.from(source.split(',')[1], 'base64').toString()).toContain(`${nb.ui.offcut} 144 mm`);
});
