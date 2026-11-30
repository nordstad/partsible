import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const setup = async (page, language, dark) => {
  await page.addInitScript(({ language, dark }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
  }, { language, dark });
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== 'GET') return route.fulfill({ status: 503, json: {} });
    if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
    if (path === '/api/health') return route.fulfill({ json: { version: '15.1.0' } });
    return route.fulfill({ status: 503, json: {} });
  });
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`approved start-page grid and mobile menu: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      await setup(page, language, dark);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await expect(page.locator('.hp-lede')).toHaveText(locale.home.lede);
      await expect(page.locator('.hp-card')).toHaveCount(5);
      for (const width of [1440, 1200, 1101, 1024, 768, 767, 640, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        const grid = await page.evaluate(() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect();
          const row = box('.app-nav-row');
          const cards = box('.hp-grid');
          const gutter = parseFloat(getComputedStyle(document.querySelector('.cat-page')).getPropertyValue('--page-gutter'));
          const control = box(innerWidth <= 1100 ? '.app-nav-menu' : '.app-nav-theme');
          return {
            left: Math.abs(box('.app-wordmark').left - cards.left),
            right: Math.abs(control.right - cards.right),
            dividerLeft: Math.abs(row.left + gutter - cards.left),
            dividerRight: Math.abs(row.right - gutter - cards.right),
            overflow: document.documentElement.scrollWidth > innerWidth,
          };
        });
        expect(grid, `shared grid at ${width}px`).toEqual({ left: 0, right: 0, dividerLeft: 0, dividerRight: 0, overflow: false });
        if (language === 'nb-NO' && dark && [1200, 390].includes(width)) {
          await page.screenshot({ path: testInfo.outputPath(`approved-${width}.png`), fullPage: true, animations: 'disabled' });
        }
      }
      const menu = page.locator('.app-nav-menu');
      await expect(menu).toHaveAccessibleName(locale.common.openMenu);
      await expect(page.locator('.app-nav-links')).toBeHidden();
      await menu.focus();
      await page.keyboard.press('Enter');
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await expect(menu).toHaveAccessibleName(locale.common.closeMenu);
      await expect(page.locator('#language-select')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await menu.click();
      await page.locator('.app-nav-links a[href="/help"]').click();
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('.app-nav-links')).toBeHidden();
      const theme = page.getByRole('button', { name: dark ? locale.common.dayEdition : locale.common.nightEdition });
      await theme.click();
      await expect(page.locator('html')).toHaveClass(dark ? '' : 'dark');
    });
  }
}

test('card motion responds to hover without layout shift and respects reduced motion', async ({ page }) => {
  await setup(page, 'en-GB', true);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/');
  const card = page.locator('.hp-card').first();
  const next = page.locator('.hp-card').nth(1);
  const nextBefore = await next.boundingBox();
  await card.hover();
  await expect(card).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -3)');
  await expect(card.locator('.hp-card-arrow')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 4, 0)');
  expect(await next.boundingBox()).toEqual(nextBefore);
  await card.focus();
  await expect(card).toHaveCSS('outline-width', '3px');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveCSS('transform', 'none');
  await expect(card).toHaveCSS('transition-duration', '0s');
  await expect(card.locator('.hp-card-arrow')).toHaveCSS('transform', 'none');
});

test('signed-in navigation retains space for the account and administration links', async ({ page }) => {
  await setup(page, 'nb-NO', true);
  await page.addInitScript(() => localStorage.setItem('auth_token', 'synthetic'));
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { id: 'synthetic', email: 'a-long-account-address@example.invalid', is_admin: true },
  }));
  await page.route('**/api/settings', route => route.fulfill({ json: { preferred_language: 'nb-NO' } }));
  await page.goto('/');
  await expect(page.locator('.app-nav-account-trigger')).toHaveCount(1);
  for (const width of [1440, 1200, 1101, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const menu = page.locator('.app-nav-menu');
    if (await menu.isVisible() && await menu.getAttribute('aria-expanded') === 'false') await menu.click();
    await expect(page.locator('.app-nav-account-trigger')).toBeVisible();
    const layout = await page.evaluate(() => {
      const links = document.querySelector('.app-nav-links').lastElementChild.getBoundingClientRect();
      const controls = document.querySelector('.app-nav-right').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        overlap: links.top < controls.bottom && controls.top < links.bottom && links.right > controls.left,
        singleRow: innerWidth <= 1100 || Math.abs(links.top - controls.top) < 8,
      };
    });
    expect(layout, `signed-in header at ${width}px`).toEqual({ overflow: false, overlap: false, singleRow: true });
  }
});

test('charcoal keeps navigation and tool icons crisp rather than muted or brown', async ({ page }) => {
  await setup(page, 'en-GB', true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass('dark');
  await expect(page.locator('.hp-card').first()).toHaveCSS('background-color', 'rgb(27, 32, 40)');
  const contrast = await page.evaluate(() => {
    const luminance = color => {
      const channels = color.match(/\d+/g).slice(0, 3).map(value => {
        const channel = Number(value) / 255;
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
      });
      return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    };
    const ratio = (foreground, background) => {
      const a = luminance(foreground), b = luminance(background);
      return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    };
    const style = selector => getComputedStyle(document.querySelector(selector));
    const tile = style('.hp-card-ic');
    return {
      navigation: ratio(style('.app-nav-link').color, style('.app-nav').backgroundColor),
      description: ratio(style('.hp-card p').color, style('.hp-card').backgroundColor),
      icon: ratio(tile.color, tile.backgroundColor),
      tile: tile.backgroundColor,
      surface: style('.hp-card').backgroundColor,
    };
  });
  expect(contrast.navigation).toBeGreaterThan(17);
  expect(contrast.description).toBeGreaterThanOrEqual(4.5);
  expect(contrast.icon).toBeGreaterThanOrEqual(3);
  expect(contrast.tile).toBe('rgb(43, 50, 61)');
  expect(contrast.surface).toBe('rgb(27, 32, 40)');
});
