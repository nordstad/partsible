import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const email = `${'long-account-name-'.repeat(8)}@example.invalid`;

const setup = async (page, language, dark, mode) => {
  await page.addInitScript(({ language, dark, mode }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
    if (mode === 'admin' || mode === 'user') localStorage.setItem('auth_token', 'synthetic');
  }, { language, dark, mode });
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, '');
    if (route.request().method() !== 'GET') return route.fulfill({ status: 503, json: {} });
    if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: mode === 'single', needs_setup: false } });
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'synthetic', email, is_admin: mode !== 'user' } });
    if (path === '/api/settings') return route.fulfill({ json: { preferred_language: language } });
    if (path === '/api/health') return route.fulfill({ json: { version: '15.1.0' } });
    return route.fulfill({ status: 503, json: {} });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    for (const mode of ['admin', 'user', 'single', 'signed-out']) {
      test(`single-row header: ${language}, dark=${dark}, ${mode}`, async ({ page }, testInfo) => {
        await setup(page, language, dark, mode);
        await page.goto('/');
        await expect(page.locator('#language-select')).toHaveValue(language);
        await expect(page.locator('.app-wordmark')).toHaveCSS('font-size', '22px');
        await expect(page.locator('.app-wordmark img')).toHaveCSS('width', '30px');
        await expect(page.locator('.app-wordmark img')).toHaveCSS('height', '30px');
        if (mode === 'admin' || mode === 'user') {
          await expect(page.getByRole('button', { name: `${locale.common.account}: ${email}`, exact: true })).toHaveCount(1);
        } else if (mode === 'single') {
          await expect(page.getByRole('link', { name: locale.common.myProjects, exact: true })).toHaveCount(1);
        } else {
          await expect(page.getByRole('button', { name: locale.common.signIn, exact: true })).toHaveCount(1);
        }
        for (const width of [1440, 1200, 1101, 1024, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 900 });
          const menu = page.locator('.app-nav-menu');
          if (width <= 1100 && await menu.getAttribute('aria-expanded') === 'false') await menu.click();
          const layout = await page.evaluate(() => {
            const rect = selector => document.querySelector(selector).getBoundingClientRect();
            const boxes = [...document.querySelectorAll('.app-nav-links > a')].map(link => link.getBoundingClientRect());
            const controls = rect('.app-nav-right');
            const logo = rect('.app-wordmark');
            const theme = rect('.app-nav-theme');
            const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            return {
              overflow: document.documentElement.scrollWidth > innerWidth,
              overlap: boxes.some((box, index) => intersects(box, controls) || intersects(box, logo) || intersects(box, theme)
                || boxes.slice(index + 1).some(other => intersects(box, other))),
              desktopSingleRow: innerWidth <= 1100 || Math.abs(logo.top + logo.height / 2 - controls.top - controls.height / 2) < 1
                && boxes.every(box => Math.abs(box.top + box.height / 2 - controls.top - controls.height / 2) < 1),
              aligned: Math.abs(logo.left - rect('.hp-grid').left) < 1,
            };
          });
          expect(layout, `${mode}, ${language}, ${width}px`).toEqual({
            overflow: false, overlap: false, desktopSingleRow: true, aligned: true,
          });
          if (mode === 'admin') {
            await expect(page.getByRole('link', { name: locale.common.admin, exact: true })).toBeVisible();
          }
          await expect(page.locator('.app-wordmark > span')).toHaveCSS('color', dark ? 'rgb(255, 122, 24)' : 'rgb(163, 79, 24)');
          if (language === 'nb-NO' && dark && mode === 'admin' && [1200, 390].includes(width)) {
            await page.screenshot({ path: testInfo.outputPath(`implemented-header-${width}.png`), fullPage: false });
          }
        }
      });
    }
  }
}

test('account disclosure supports keyboard, dismissal, navigation and resize recovery', async ({ page }) => {
  await setup(page, 'en-GB', true, 'admin');
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/');
  const account = page.getByRole('button', { name: `Account: ${email}`, exact: true });
  const signout = page.getByRole('button', { name: 'Sign out', exact: true });
  await expect(account).toHaveAttribute('aria-expanded', 'false');
  await expect(signout).toHaveCount(0);
  await account.focus();
  await page.keyboard.press('Enter');
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  const panel = page.locator('.app-nav-account-options');
  await expect(panel).toContainText(email);
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'My projects', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(signout).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(account).toBeFocused();
  await expect(signout).toHaveCount(0);
  await account.click();
  await signout.focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('.app-nav-theme')).toBeFocused();
  await expect(signout).toHaveCount(0);
  await account.click();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(signout).toHaveCount(0);
  await account.click();
  await page.getByRole('link', { name: 'My projects', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(signout).toHaveCount(0);
  await account.click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(signout).toHaveCount(0);
  await page.goto('/');
  await account.click();
  await signout.focus();
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole('button', { name: 'Open menu', exact: true });
  await expect(menu).toBeFocused();
  await expect(signout).toHaveCount(0);
  await menu.click();
  await account.click();
  expect(await panel.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth;
  })).toBe(true);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(account).toBeFocused();
  await expect(page.locator('.app-nav-menu')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.app-nav-menu')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.app-nav-menu')).toBeFocused();
});

test('tool hover draws an underline without moving targets and respects reduced motion', async ({ page }) => {
  await setup(page, 'en-GB', true, 'admin');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/cutting');
  const current = page.locator('.app-nav-links a[href="/cutting"]');
  const link = page.locator('.app-nav-links a[href="/sheet-cutting"]');
  await expect(page.locator('.app-nav-account-trigger')).toBeVisible();
  await expect(link).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(current).toHaveAttribute('aria-current', 'page');
  const targetBefore = await link.boundingBox();
  const currentBefore = await current.boundingBox();
  const line = () => link.evaluate(el => {
    const style = getComputedStyle(el, '::after');
    return { transform: style.transform, duration: style.transitionDuration, origin: style.transformOrigin };
  });
  await link.hover();
  await expect(link.locator('span')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -1)');
  await expect.poll(async () => (await line()).transform).toBe('matrix(1, 0, 0, 1, 0, 0)');
  expect((await line()).duration).toBe('0.18s');
  expect((await line()).origin).toMatch(/^0px /);
  expect(await link.boundingBox()).toEqual(targetBefore);
  expect(await current.boundingBox()).toEqual(currentBefore);
  await current.hover();
  await expect(current.locator('span')).toHaveCSS('transform', 'none');
  await expect.poll(async () => (await line()).transform).toBe('matrix(0, 0, 0, 1, 0, 0)');
  expect((await line()).duration).toBe('0.12s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await link.hover();
  await expect(link.locator('span')).toHaveCSS('transform', 'none');
  expect((await line()).duration).toBe('0s');
  expect((await line()).transform).toBe('matrix(1, 0, 0, 1, 0, 0)');
  await current.hover();
  await link.focus();
  await expect(link).toHaveCSS('outline-width', '3px');
  expect((await line()).transform).toBe('matrix(1, 0, 0, 1, 0, 0)');
});

test('wordmark hover moves only its symbol, keeps the text fixed and respects reduced motion', async ({ page }) => {
  await setup(page, 'en-GB', true, 'admin');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/');
  await expect(page.locator('.app-nav-account-trigger')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const wordmark = page.getByRole('link', { name: 'partsible', exact: true });
  const next = page.locator('.app-nav-links a').first();
  const before = await wordmark.boundingBox();
  const nextBefore = await next.boundingBox();
  await wordmark.hover();
  await expect(wordmark.locator('span')).toHaveCSS('transform', 'none');
  await expect.poll(() => wordmark.locator('img').evaluate(el => {
    const matrix = new DOMMatrix(getComputedStyle(el).transform);
    return { angle: Math.round(Math.atan2(matrix.b, matrix.a) * 180 / Math.PI), y: matrix.f };
  })).toEqual({ angle: -6, y: -1 });
  expect(await wordmark.boundingBox()).toEqual(before);
  expect(await next.boundingBox()).toEqual(nextBefore);
  await next.hover();
  await expect(wordmark.locator('span')).toHaveCSS('transform', 'none');
  await expect(wordmark.locator('img')).toHaveCSS('transform', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await wordmark.hover();
  await expect(wordmark.locator('span')).toHaveCSS('transform', 'none');
  await expect(wordmark.locator('img')).toHaveCSS('transform', 'none');
  await expect(wordmark.locator('span')).toHaveCSS('transition-duration', '0s');
  await next.hover();
  await wordmark.focus();
  await expect(wordmark).toHaveCSS('outline-width', '3px');
  await expect(wordmark).toHaveAttribute('href', '/');
});
