import { expect, test } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import nb from '../../src/i18n/locales/nb-NO.js';
import sv from '../../src/i18n/locales/sv-SE.js';

const product = {
  id: 'local:regel:45x95', kind: 'board', type: 'regel', thickness: 45, width: 95,
  lengths: [2400, 3600], formats: [], species: [], treatments: [], grades: [], profiles: [], sources: [],
};

for (const [language, locale] of Object.entries({ 'en-GB': en, 'nb-NO': nb, 'sv-SE': sv })) {
  for (const dark of [false, true]) {
    for (const role of ['user', 'admin']) {
      test(`Settings layout: ${language}, ${dark ? 'night' : 'light'}, ${role}`, async ({ page }, testInfo) => {
        await page.addInitScript(({ dark, language }) => {
          localStorage.setItem('auth_token', 'agent-settings-layout');
          localStorage.setItem('darkMode', String(dark));
          localStorage.setItem('partsible_language', language);
        }, { dark, language });
        const responses = {
          '/api/auth/setup-status': { needs_setup: false, single_user: false },
          '/api/auth/me': { id: `agent-${role}`, email: `agent-${role}@example.invalid`, is_admin: role === 'admin' },
          '/api/settings': { preferred_language: language, default_board_lengths: [2400, 3600], default_saw_blade_width: 3,
            default_sheet_sizes: [{ width: 1220, height: 2440 }, { width: 900, height: 1800 }] },
          '/api/catalogue': { types: [], details: {}, products: [product] },
          '/api/admin/catalogue': [{ product, origin: 'local', hidden: false }],
        };
        await page.route('**/api/**', route => {
          const json = responses[new URL(route.request().url()).pathname.replace(/\/$/, '')];
          return json && route.request().method() === 'GET' ? route.fulfill({ json }) : route.abort();
        });
        await page.goto('/settings');
        const title = page.getByRole('heading', { level: 1, name: locale.common.settings });
        const defaults = page.getByRole('region', { name: locale.settings.title, exact: true });
        const catalogue = page.getByRole('region', { name: locale.boardUi.productCatalogue, exact: true });
        await expect(defaults.locator('#board-lengths input').first()).toHaveValue('2400');
        await expect(defaults.getByRole('group', { name: locale.common.sheetCutting })).toBeVisible();
        await expect(defaults.locator('#sheet-sizes-help')).toHaveText(locale.settings.sheetSizesHelp);
        await expect(defaults).not.toContainText('settings.');
        await expect(page.locator('.app-nav-theme')).toHaveAttribute('aria-pressed', String(dark));
        if (role === 'admin') {
          await expect(catalogue.getByRole('button', { name: locale.catalogueAdmin.edit, exact: true })).toBeVisible();
        } else {
          await expect(catalogue).toHaveCount(0);
          await expect(page.locator('#catalogue-search')).toHaveCount(0);
        }
        await page.evaluate(() => document.fonts.ready);
        for (const width of [1440, 1024, 768, 390, 320]) {
          await test.step(`${width}px`, async () => {
            await page.setViewportSize({ width, height: 900 });
            const logo = await page.locator('.app-wordmark').boundingBox();
            const lastControl = await page.locator(width > 1100 ? '.app-nav-theme' : '.app-nav-menu').boundingBox();
            for (const element of [title, defaults, ...(role === 'admin' ? [catalogue] : [])]) {
              const box = await element.boundingBox();
              expect(Math.abs(box.x - logo.x)).toBeLessThan(1);
              expect(Math.abs(box.x + box.width - lastControl.x - lastControl.width)).toBeLessThan(1);
            }
            if (role === 'admin') {
              const first = await defaults.boundingBox();
              expect((await catalogue.boundingBox()).y).toBeGreaterThan(first.y + first.height);
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            if (language === 'nb-NO' && dark && role === 'admin' && [1440, 390].includes(width)) {
              await page.screenshot({ fullPage: true, path: testInfo.outputPath(`settings-${width}.png`) });
            }
          });
        }
      });
    }
  }
}
