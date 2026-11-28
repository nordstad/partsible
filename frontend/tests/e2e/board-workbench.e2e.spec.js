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

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`Workbench layout: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      await setup(page, language, dark);
      await expect(page.locator('.board-part-length input')).toHaveCount(1);
      await expect(page.locator('.board-part-length input')).toHaveValue('');
      await expect(page.locator('.btn-order')).toBeDisabled();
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
