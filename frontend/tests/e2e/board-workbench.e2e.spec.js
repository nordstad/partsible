import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const setup = async (page, language, dark) => {
  await page.addInitScript(({ language, dark }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
    localStorage.setItem('auth_token', 'workbench-test');
  }, { language, dark });
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, '');
    if (route.request().method() !== 'GET') return route.fulfill({ status: 503, json: {} });
    if (path.endsWith('/auth/setup-status')) return route.fulfill({ json: { needs_setup: false, single_user: false } });
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'workbench-test', email: 'workbench@example.test', is_admin: true } });
    if (path.endsWith('/settings')) return route.fulfill({ json: { default_currency: 'SEK', preferred_language: language, catalogue_country: language === 'nb-NO' ? 'NO' : 'SE' } });
    if (path.endsWith('/projects') || path.endsWith('/project-groups')) return route.fulfill({ json: [] });
    if (path.endsWith('/catalogue')) return route.fulfill({ json: {
      country: language === 'nb-NO' ? 'NO' : 'SE',
      types: [], products: [], details: { species: [], treatment: [], grade: [], profile: [] },
    } });
    if (path.endsWith('/health')) return route.fulfill({ json: { version: '15.1.0' } });
    return route.fulfill({ status: 503, json: {} });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/cutting');
  await expect(page.locator('.board-workbench')).toBeVisible();
};

test.describe('Board measurement feedback', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 900 } });

  test('tracks touch and keyboard focus with reduced motion', async ({ page }) => {
    await setup(page, 'en-GB', false);
    const art = page.locator('.board-art');
    const idle = await page.locator('label[for="board-thickness"]').evaluate(el => getComputedStyle(el).color);
    const highlighted = async (id, guide) => {
      await expect(page.locator(`#${id}`)).toBeFocused();
      const label = page.locator(`label[for="${id}"]`);
      const color = await label.evaluate(el => getComputedStyle(el).color);
      expect(color).not.toBe(idle);
      await expect(art.locator(guide)).toBeVisible();
      await expect(art.locator(guide)).toHaveCSS('color', color);
    };
    await page.locator('#board-thickness').fill('34');
    await highlighted('board-thickness', '.measure-thickness');
    await page.keyboard.press('Tab');
    await highlighted('board-width', '.measure-width');
    await page.locator('#board-width').fill('24');
    await expect(art.locator('.measure-width')).toHaveText('24 mm');
    await page.getByLabel('Start from a larger board', { exact: true }).tap();
    await page.locator('#stock-thickness').fill('45');
    await page.locator('#stock-width').fill('45');
    await highlighted('stock-width', '.stock-width');
    await page.locator('#board-thickness').tap();
    await expect(art.locator('.finished-thickness')).not.toHaveCSS('stroke', 'none');
    await expect(art.locator('.finished-width')).toHaveCSS('stroke', 'none');
    await page.locator('#saw-kerf').tap();
    await highlighted('saw-kerf', '.measure-kerf');
    await expect(art.locator('.board-section-preview')).toBeHidden();
    await expect(art.locator('.timber-view > g').first()).toHaveCSS('transition-duration', '0s');
    await page.locator('#stock-thickness').tap();
    await highlighted('stock-thickness', '.stock-thickness');
    await expect(art.locator('.timber-view')).toBeHidden();
  });
});

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`Workbench layout: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      await setup(page, language, dark);
      await expect(page.locator('.board-workbench .fold')).toHaveCount(1);
      await expect(page.locator('.board-part-length input')).toHaveCount(1);
      await expect(page.locator('.board-part-length input')).toHaveValue('');
      await expect(page.locator('.btn-order')).toBeEnabled();
      await expect(page.getByRole('combobox', { name: locale.boardUi.productCatalogue })).toBeVisible();
      await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
      await page.locator('#board-thickness').fill('45');
      await page.locator('#board-width').fill('95');
      await expect(page.locator('.btn-order')).toBeEnabled();
      await page.evaluate(() => document.fonts.ready);
      for (const width of [1440, 1200, 1024, 981, 980, 768, 640, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        const layout = await page.evaluate(() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect();
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            overflowing: [...document.querySelectorAll('main *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).slice(0, 12).map(el => ({ tag: el.tagName, className: el.className, width: el.getBoundingClientRect().width, right: el.getBoundingClientRect().right })),
            parts: { x: box('#board-parts').x, y: box('#board-parts').y, right: box('#board-parts').right },
            stock: { x: box('#board-stock').x, y: box('#board-stock').y },
            alignment: Math.abs(box('.board-product-field input').top - box('#board-catalogue').top),
            nameWidth: box('.parts-table input[type="text"]').width,
            nameBelow: box('.parts-table input[type="text"]').top > box('.board-part-length input').bottom,
          };
        });
        expect(layout.overflow, `overflow at ${width}px: ${JSON.stringify(layout.overflowing)}`).toBe(false);
        if (width > 980) {
          expect(layout.parts.y).toBe(layout.stock.y);
          expect(layout.stock.x - layout.parts.right).toBe(24);
          expect(layout.alignment).toBeLessThanOrEqual(1);
        } else {
          expect(layout.stock.x).toBe(layout.parts.x);
          expect(layout.stock.y).toBeGreaterThan(layout.parts.y);
        }
        if (width <= 640) {
          expect(layout.nameWidth).toBeGreaterThanOrEqual(140);
          expect(layout.nameBelow).toBe(true);
        }
        if (language === 'nb-NO' && dark && [1440, 1024, 390, 320].includes(width)) {
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          await page.screenshot({ path: testInfo.outputPath(`workbench-${width}.png`), fullPage: true, animations: 'disabled' });
        }
      }
      await expect(page.locator('#board-stock input[type="number"]')).toHaveCount(4);
      await expect(page.locator('.stock-price-input')).toHaveCount(0);
      const disclosure = page.locator('#board-pricing .fold-head');
      await disclosure.focus();
      await page.keyboard.press('Enter');
      await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#board-pricing .stock-price-input')).toHaveCount(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
      await page.keyboard.press('Tab');
      await expect(page.locator('#board-pricing input[type="checkbox"]')).toBeFocused();
      if (language === 'nb-NO' && dark) {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.screenshot({ path: testInfo.outputPath('workbench-pricing.png'), fullPage: true, animations: 'disabled' });
      }
    });
  }
}

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`actionable readiness and cost guidance: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      const calculations = [];
      page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/cutting-plans')) calculations.push(request.url());
      });
      await setup(page, language, dark);
      const submit = page.getByRole('button', { name: locale.workflow.planTheCuts, exact: true });
      const materialAction = page.getByRole('button', { name: locale.boardUi.checkMaterial });
      const partsAction = page.getByRole('button', { name: locale.boardUi.checkParts });
      await expect(materialAction).toBeVisible();
      await expect(partsAction).toBeVisible();
      await expect(page.locator('#board-material [aria-invalid=true]')).toHaveCount(0);
      await expect(page.locator('#board-parts [aria-invalid=true]')).toHaveCount(0);
      if (language === 'nb-NO') {
        for (const width of [1440, 390, 320]) {
          await page.setViewportSize({ width, height: 1000 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
          await page.screenshot({ path: testInfo.outputPath(`readiness-empty-${dark ? 'night' : 'day'}-${width}.png`), fullPage: true, animations: 'disabled' });
        }
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
      await submit.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#board-thickness')).toBeFocused();
      await expect(page.locator('#board-thickness')).toHaveAttribute('aria-invalid', 'true');
      await page.locator('#board-thickness').fill('45');
      await page.locator('#board-width').fill('95');
      await expect(materialAction).toHaveCount(0);
      await partsAction.click();
      await expect(page.locator('#length-0')).toBeFocused();
      await page.locator('#length-0').fill('1200');
      await page.locator('#quantity-0').fill('4');
      await expect(page.getByRole('heading', { name: locale.boardUi.readyToPlan })).toBeVisible();
      await page.locator('#board-pricing .fold-head').click();
      const cost = page.getByRole('radio', { name: new RegExp(`^${locale.ui.leastMoney}`) });
      await expect(cost).toBeEnabled();
      await cost.check();
      await expect(page.locator('#lowest-cost-help')).toBeVisible();
      const price = page.locator('#board-price-2500');
      await expect(price).not.toHaveAttribute('aria-invalid', 'true');
      await page.locator('#lowest-cost-help button').focus();
      await page.keyboard.press('Enter');
      await expect(price).toBeFocused();
      await page.locator('#board-pricing .fold-head').click();
      await submit.click();
      await expect(price).toBeVisible();
      await expect(price).toBeFocused();
      await expect(price).toHaveAccessibleDescription(locale.boardUi.priceRequired);
      await expect(cost).toBeChecked();
      for (const width of [1440, 1024, 768, 640, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), `cost errors overflow at ${width}px`).toBe(false);
      }
      if (language === 'nb-NO' && dark) {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, behavior: 'instant' }); });
        await page.screenshot({ path: testInfo.outputPath('readiness-missing-prices.png'), fullPage: true, animations: 'disabled' });
      }
      for (const length of [2500, 3600, 4200, 5100]) await page.locator(`#board-price-${length}`).fill('25');
      await expect(page.locator('#lowest-cost-help')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: locale.boardUi.readyToPlan })).toBeVisible();
      await price.fill('');
      await expect(cost).toBeChecked();
      await expect(page.locator('#lowest-cost-help')).toBeVisible();
      await price.fill('25');
      await page.getByLabel(locale.ui.onePriceAll, { exact: true }).check();
      await page.locator('#uniform-stock-price').fill('');
      await submit.click();
      await expect(page.locator('#uniform-stock-price')).toBeFocused();
      await expect(page.locator('#uniform-stock-price')).toHaveAccessibleDescription(locale.boardUi.priceRequired);
      await page.locator('#uniform-stock-price').fill('20');
      await expect(page.getByRole('heading', { name: locale.boardUi.readyToPlan })).toBeVisible();
      expect(calculations).toEqual([]);
    });
  }
}

test('pricing follows edited stock, preserves entered prices and supports a common price', async ({ page }) => {
  await setup(page, 'en-GB', true);
  await page.locator('#board-pricing .fold-head').click();
  const price = length => page.getByLabel(`Price per metre in SEK for the ${length} mm length`, { exact: true });
  await price(2500).fill('30');
  await page.locator('#board-pricing .fold-head').click();
  await page.locator('#board-pricing .fold-head').click();
  await expect(price(2500)).toHaveValue('30');
  await page.getByRole('checkbox', { name: 'One price for all lengths' }).check();
  await expect(page.locator('.stock-price-input')).toHaveCount(0);
  await page.locator('#uniform-stock-price').fill('25');
  await expect(page.getByRole('radio', { name: /Lowest cost/ })).toBeEnabled();
  await page.getByRole('button', { name: 'Add stock length', exact: true }).click();
  await page.getByLabel('Board length in millimetres, row 5', { exact: true }).fill('6000');
  await expect(page.getByRole('radio', { name: /Lowest cost/ })).toBeEnabled();
  await page.getByRole('checkbox', { name: 'One price for all lengths' }).uncheck();
  await expect(price(6000)).toHaveValue('25');
  await page.getByRole('button', { name: 'Remove board length, row 5', exact: true }).click();
  await expect(price(6000)).toHaveCount(0);
  await expect(price(2500)).toHaveValue('25');
});
