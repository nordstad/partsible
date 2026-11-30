import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const product = (id, width) => ({
  id, type: 'regel', kind: 'board', country: 'SE', thickness: 45, width,
  lengths: [2400, 3000], formats: [], max_length: null, species: [], treatments: [],
  grades: ['C24'], profiles: [], sources: [], note: null,
});
const vocabulary = {
  country: 'SE', country_name: 'Sweden',
  types: [{ key: 'regel', kind: 'board', rank: 10, labels: { en: 'Framing timber', sv: 'Träreglar', nb: 'Reisverk' }, aliases: [], details: [] }],
  details: { species: [], treatment: [], profile: [] }, products: [],
};
const setup = async (page, language, dark, { singleUser = false, manyUsers = false } = {}) => {
  const users = [
    { id: 'owner', email: 'owner@example.invalid', is_admin: true, is_active: true },
    { id: 'maker', email: 'maker.with.a.long.address@example.invalid', is_admin: false, is_active: true },
  ].map(u => ({ ...u, project_count: 12, sheet_project_count: 4, created_at: '2026-10-01T12:00:00Z' }));
  if (manyUsers) users.push(...Array.from({ length: 12 }, (_, index) => ({
    ...users[1], id: `extra-${index}`, email: `member-${index}@example.invalid`,
  })));
  const rows = [
    { product: product('se:regel:45x95', 95), origin: 'builtin', hidden: false },
    { product: product('local:regel:45x70', 70), origin: 'local', hidden: false },
  ];
  const writes = [], unexpected = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ language, dark, singleUser }) => {
    if (!singleUser) localStorage.setItem('auth_token', 'synthetic-admin');
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
  }, { language, dark, singleUser });
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, '');
    if (request.method() !== 'GET') {
      writes.push({ path, method: request.method() });
      if (path === '/api/admin/users/maker/toggle-admin') {
        users[1].is_admin = request.postDataJSON().is_admin;
        return route.fulfill({ json: users[1] });
      }
      if (path === '/api/admin/users/maker/password') return route.fulfill({ json: {} });
      if (path.endsWith('/hide')) {
        rows[1].hidden = true;
        return route.fulfill({ json: rows[1] });
      }
      unexpected.push(path);
      return route.fulfill({ status: 409, json: { detail: 'Unexpected write blocked' } });
    }
    const data = {
      '/api/auth/setup-status': { single_user: singleUser, needs_setup: false },
      '/api/auth/me': users[0],
      '/api/settings': { preferred_language: language },
      '/api/admin/stats': { total_users: users.length, active_users: 2, admin_users: users.filter(u => u.is_admin).length, total_projects: 24, total_sheet_projects: 8 },
      '/api/admin/users': users,
      '/api/admin/catalogue': rows,
      '/api/catalogue': vocabulary,
    }[path];
    if (data === undefined) unexpected.push(path);
    return route.fulfill({ json: data ?? [] });
  });
  await page.goto('/admin');
  return { writes, unexpected, errors };
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) test(`${language} dark=${dark}: administration tasks`, async ({ page }, testInfo) => {
    const state = await setup(page, language, dark);
    const inspect = async name => {
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${name} ${width}`).toBe(false);
        const ids = await page.locator('[id]').evaluateAll(nodes => nodes.map(node => node.id));
        expect(new Set(ids).size).toBe(ids.length);
        if (language === 'en-GB' && [1440, 390].includes(width)) {
          await page.screenshot({ path: testInfo.outputPath(`${name}-${width}.png`), fullPage: true });
        }
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    };
    const manage = page.getByRole('button', { name: `${locale.adminUi.manageAccess} · maker.with.a.long.address@example.invalid`, exact: true });
    await expect(manage).toBeVisible();
    await expect(page.getByRole('button', { name: locale.ui.makeAdmin, exact: true })).toHaveCount(0);
    await inspect('users');
    await manage.click();
    await expect(page.getByRole('heading', { name: 'maker.with.a.long.address@example.invalid' })).toBeFocused();
    await inspect('access');
    await page.getByRole('button', { name: locale.ui.makeAdmin, exact: true }).click();
    await expect(page.getByRole('button', { name: locale.ui.removeAdmin, exact: true })).toBeEnabled();
    await expect(page.getByRole('status')).toContainText('maker.with.a.long.address@example.invalid');
    await page.getByRole('button', { name: locale.ui.resetPasscode, exact: true }).click();
    const input = page.locator('.admin-password input');
    await expect(input).toBeFocused();
    await input.fill('short');
    await page.locator('.admin-password').getByRole('button', { name: locale.ui.resetPasscode, exact: true }).click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await input.fill('Synthetic1!');
    await page.locator('.admin-password').getByRole('button', { name: locale.ui.resetPasscode, exact: true }).click();
    await expect(input).toHaveCount(0);
    await page.getByRole('button', { name: locale.common.close, exact: true }).click();
    await expect(manage).toBeFocused();
    const owner = page.getByRole('button', { name: `${locale.adminUi.manageAccess} · owner@example.invalid`, exact: true });
    await owner.click();
    await expect(page.getByRole('button', { name: locale.ui.removeAdmin, exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: locale.ui.delete, exact: true })).toBeDisabled();
    await page.getByRole('button', { name: locale.catalogueAdmin.tab.catalogue, exact: true }).click();
    await expect(page.getByRole('heading', { name: locale.adminUi.products })).toBeVisible();
    await inspect('catalogue');
    const more = page.getByRole('button', { name: new RegExp(`^${locale.adminUi.moreActions}`) }).last();
    await more.click();
    await expect(page.getByRole('button', { name: locale.ui.delete, exact: true })).toBeVisible();
    await inspect('actions');
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
    await more.click();
    await page.getByRole('button', { name: locale.ui.delete, exact: true }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: locale.ui.cancel, exact: true }).click();
    await page.getByRole('button', { name: locale.catalogueAdmin.addTitle, exact: true }).click();
    const form = page.getByRole('form', { name: locale.catalogueAdmin.addTitle });
    await expect(form.getByRole('heading', { name: locale.catalogueAdmin.addTitle, exact: true })).toBeFocused();
    await inspect('editor');
    await form.getByRole('button', { name: locale.catalogueAdmin.add, exact: true }).click();
    await expect(form.getByLabel(locale.catalogueAdmin.type, { exact: false })).toBeFocused();
    await expect(form.getByRole('alert')).toBeVisible();
    await form.getByRole('button', { name: locale.ui.cancel, exact: true }).click();
    await expect(page.getByRole('button', { name: locale.catalogueAdmin.addTitle, exact: true })).toBeFocused();
    expect(state.writes).toEqual([
      { path: '/api/admin/users/maker/toggle-admin', method: 'PUT' },
      { path: '/api/admin/users/maker/password', method: 'PUT' },
    ]);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test('single-user instances retain catalogue management without account controls', async ({ page }) => {
  const state = await setup(page, 'en-GB', false, { singleUser: true });
  await expect(page.getByRole('heading', { name: 'Catalogue', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Users', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add product', exact: true })).toBeVisible();
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

for (const width of [1440, 390]) test(`opening access keeps the selected row and panel heading below the sticky navigation at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 });
  await setup(page, 'en-GB', true, { manyUsers: true });
  const trigger = page.getByRole('button', { name: 'Manage access · owner@example.invalid', exact: true });
  const before = await trigger.locator('xpath=ancestor::tr').boundingBox();
  await trigger.click();
  const heading = page.getByRole('heading', { name: 'owner@example.invalid', exact: true });
  await expect(heading).toBeFocused();
  const nav = await page.locator('.app-nav').boundingBox();
  const selected = await trigger.locator('xpath=ancestor::tr').boundingBox();
  const title = await heading.boundingBox();
  expect(selected.y, 'inline expansion must not move the selected user row').toBeCloseTo(before.y, 0);
  expect(selected.y, 'selected user row must not scroll behind the sticky header').toBeGreaterThanOrEqual(nav.y + nav.height);
  expect(title.y, 'access heading must remain visible').toBeGreaterThanOrEqual(nav.y + nav.height);
});
