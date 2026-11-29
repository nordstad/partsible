import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';
import { mixed } from './fixtures/sheetPlan.js';

const deferred = () => {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
};
const formats = [
  { id: 'sheet_1', width: 1200, height: 2500, price_per_sheet: 500 },
  { id: 'sheet_2', width: 1000, height: 1200, price_per_sheet: 350 },
];
const stock = {
  available_sheet_formats: formats, optimization_goal: 'cost',
  pricing: { currency: 'SEK', vat_rate: 25, prices_include_vat: true },
};
const original = {
  id: 'edit-sheet', name: 'Synthetic shelf', project_group_id: 'workshop',
  parts_data: [{ id: 'part_1', name: 'Shelf', width: 900, height: 1100, quantity: 3 }],
  sheet_thickness: 18, kerf_width: 3, allow_rotation: true, stock_options: stock,
  material_type: 'Synthetic birch',
  product: {
    type: 'custom', name: 'Synthetic birch', thickness: 18,
    details: { species: 'birch', grade: 'BB/BB', treatment: 'unfinished' },
    detail_labels: { species: 'Birch', grade: 'BB/BB', treatment: 'Unfinished' },
  },
};

const setup = async (page, { language = 'en-GB', dark = true, ...overrides } = {}) => {
  const state = {
    groups: [{ id: 'workshop', name: 'Synthetic workshop' }], plans: [],
    groupWrites: [], planWrites: [], unexpected: [], saved: null,
    groupsGate: null, groupGate: null, planGate: null,
    groupsError: false, groupError: false, planError: false, ...overrides,
  };
  await page.addInitScript(({ language, dark }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
    localStorage.setItem('auth_token', 'synthetic-sheet-save');
  }, { language, dark });
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/\/$/, '');
    const method = request.method();
    if (method !== 'GET') {
      if (path === '/api/sheet-optimization') return route.fulfill({ json: mixed });
      if (path === '/api/project-groups') {
        const body = request.postDataJSON();
        state.groupWrites.push(body);
        if (state.groupGate) await state.groupGate.promise;
        if (state.groupError) return route.fulfill({ status: 503, json: { detail: 'Synthetic project failure' } });
        return route.fulfill({ json: { id: 'created', ...body } });
      }
      if (/^\/api\/sheet-projects(?:\/[^/]+)?$/.test(path)) {
        const body = request.postDataJSON();
        state.planWrites.push({ method, path, body });
        if (state.planGate) await state.planGate.promise;
        if (state.planError) return route.fulfill({ status: 503, json: { detail: 'Synthetic plan failure' } });
        state.saved = { id: method === 'PUT' ? 'edit-sheet' : 'saved-sheet', ...body };
        return route.fulfill({ json: state.saved });
      }
      state.unexpected.push({ path, method });
      return route.fulfill({ status: 503, json: {} });
    }
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'sheet-save-test', email: 'test@example.invalid' } });
    if (path === '/api/settings') return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK' } });
    if (path.includes('/catalogue')) return route.fulfill({ status: 503, json: {} });
    if (path === '/api/project-groups') {
      if (state.groupsGate) await state.groupsGate.promise;
      return state.groupsError
        ? route.fulfill({ status: 503, json: { detail: 'Synthetic list failure' } })
        : route.fulfill({ json: state.groups });
    }
    if (path === '/api/sheet-projects') return route.fulfill({ json: state.plans });
    if (/^\/api\/sheet-projects\/[^/]+$/.test(path)) return route.fulfill({ json: state.saved });
    return route.fulfill({ json: [] });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  return state;
};

const openSave = async (page, locale = en, edit = false) => {
  await page.goto(edit ? '/sheet-cutting?edit=edit-sheet' : '/sheet-cutting');
  if (edit) {
    await expect(page.locator('#sheet-thickness')).toHaveValue('18');
  } else {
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
  }
  await page.locator('button.btn-order[type=submit]').click();
  await page.getByRole('button', { name: locale.ui.nameAndSave, exact: true }).click();
  await expect(page.locator('.board-save h1')).toHaveText(locale.workflow.saveThisPlan);
};

const checkLayout = async (page, locale, testInfo, label) => {
  const form = page.locator('.board-save');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const primary = await form.locator('.btn-order').boundingBox();
    const back = await form.getByRole('button', { name: locale.workflow.backToPlan, exact: true }).boundingBox();
    if (width <= 390) {
      expect(primary.y + primary.height).toBeLessThanOrEqual(back.y);
      expect(primary.width).toBeCloseTo((await form.boundingBox()).width);
    } else {
      expect(primary.width).toBe(224);
      expect(primary.x).toBeGreaterThan(back.x);
    }
    if ([1440, 320].includes(width)) {
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
      await page.screenshot({ path: testInfo.outputPath(`${label}-${width}.png`), fullPage: true, animations: 'disabled' });
    }
  }
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`sheet save parity: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      const state = await setup(page, { language, dark, groupGate: deferred(), planGate: deferred(), planError: true });
      await openSave(page, locale);
      const form = page.locator('.board-save'), name = page.locator('#plan-name');
      await expect(form.locator('.sec-card-status')).toHaveText(locale.boardSaveUi.enterName);
      await expect(name).toHaveAttribute('aria-required', 'true');
      await expect(name).not.toHaveAttribute('placeholder');
      for (const value of ['', '   ']) {
        await name.fill(value);
        await form.locator('[type=submit]').click();
        await expect(name).toBeFocused();
        await expect(name).toHaveAttribute('aria-invalid', 'true');
        await expect(name).toHaveAttribute('aria-describedby', 'plan-name-error');
        expect(state.planWrites).toHaveLength(0);
        expect(state.groupWrites).toHaveLength(0);
      }
      await name.fill('Synthetic shelf');
      await expect(form.locator('.sec-card-status')).toHaveText(locale.boardSaveUi.ready);
      await expect(name).toHaveAttribute('aria-invalid', 'false');
      await page.locator('#plan-project').selectOption('__new__');
      const optional = form.getByRole('textbox', { name: `${locale.ui.newProjectName} ${locale.formUi.optionalMark}`, exact: true });
      await optional.fill('   ');
      await expect(form).toContainText(locale.documentUi.projectNameFallback.replace('{{name}}', 'Synthetic shelf'));
      await checkLayout(page, locale, testInfo, 'new-project');
      await optional.press('Enter');
      await expect(form.locator('fieldset')).toHaveAttribute('aria-busy', 'true');
      await expect(name).toBeDisabled();
      await expect(optional).toBeDisabled();
      await expect(page.locator('#plan-project')).toBeDisabled();
      await expect(form.getByRole('button', { name: locale.workflow.backToPlan, exact: true })).toBeDisabled();
      await expect(page.locator('.plan-step-btn:enabled')).toHaveCount(0);
      await expect(form.locator('.board-save-pending')).toBeVisible();
      await expect(form.locator('.board-save-pending')).toHaveText(locale.boardSaveUi.pending);
      await page.screenshot({ path: testInfo.outputPath('pending-320.png'), fullPage: true, animations: 'disabled' });
      await form.evaluate(el => { el.requestSubmit(); el.requestSubmit(); });
      expect(state.groupWrites).toEqual([{ name: 'Synthetic shelf' }]);
      state.groupGate.release();
      await expect.poll(() => state.planWrites.length).toBe(1);
      await form.evaluate(el => el.requestSubmit());
      expect(state.planWrites).toHaveLength(1);
      state.planGate.release();
      await expect(form.locator('.board-save-error h2')).toBeFocused();
      await expect(form.locator('.board-save-error h2')).toHaveText(locale.boardSaveUi.saveFailed);
      await expect(name).toHaveValue('Synthetic shelf');
      await expect(page.locator('#plan-project')).toHaveValue('created');
      await page.screenshot({ path: testInfo.outputPath('save-error-320.png'), fullPage: true, animations: 'disabled' });
      state.planError = false;
      await form.getByRole('button', { name: locale.boardSaveUi.retrySave, exact: true }).click();
      await expect(form.locator('h1')).toHaveText(locale.boardSaveUi.savedTitle);
      await expect(form.locator('h1')).toBeFocused();
      await expect(form.locator('[role=status]')).toHaveText(locale.workflow.planSaved);
      await expect(form.locator('.saved-mark')).toContainText('Synthetic shelf');
      await expect(form.locator('.saved-mark button')).toHaveCount(0);
      await expect(form.locator('.board-save-links a.btn-text')).toHaveCount(2);
      const open = form.getByRole('link', { name: locale.projectUi.openPlan, exact: true });
      await expect(open).toHaveAttribute('href', '/sheet-cutting/plan/saved-sheet');
      expect(state.groupWrites).toHaveLength(1);
      expect(state.planWrites).toHaveLength(2);
      expect(state.planWrites[1].body).toMatchObject({
        name: 'Synthetic shelf', project_group_id: 'created', stock_options: stock,
        sheet_width: null, sheet_height: null, optimization_result: mixed,
      });
      await checkLayout(page, locale, testInfo, 'completed');
      expect(state.unexpected).toEqual([]);
    });
  }
}

test('sheet project loading/error recovery retains the name and uses the existing destination', async ({ page }) => {
  const state = await setup(page, { groupsGate: deferred(), groupsError: true });
  await openSave(page);
  const form = page.locator('.board-save');
  await page.locator('#plan-name').fill('Synthetic retained name');
  await expect(form).toContainText(en.boardSaveUi.projectsLoading);
  await expect(form.locator('[type=submit]')).toBeDisabled();
  await expect(form.getByRole('textbox')).toHaveCount(1);
  await form.evaluate(el => el.requestSubmit());
  state.groupsGate.release();
  await expect(form).toContainText(en.boardSaveUi.projectsLoadFailed);
  state.groupsError = false;
  await form.getByRole('button', { name: en.boardSaveUi.retryProjects }).click();
  await expect(page.locator('#plan-project')).toBeFocused();
  await expect(page.locator('#plan-name')).toHaveValue('Synthetic retained name');
  await form.locator('[type=submit]').click();
  await expect(form.locator('h1')).toHaveText(en.boardSaveUi.savedTitle);
  expect(state.groupWrites).toHaveLength(0);
  expect(state.planWrites).toHaveLength(1);
  expect(state.planWrites[0].body.project_group_id).toBe('workshop');
  expect(state.unexpected).toEqual([]);
});

test('sheet project creation failure has specific feedback and retry retains the first-project default', async ({ page }) => {
  const state = await setup(page, { groups: [], groupError: true });
  await openSave(page);
  const form = page.locator('.board-save');
  await expect(form.getByRole('textbox', { name: 'New project name (optional)' })).toHaveValue('My plans');
  await page.locator('#plan-name').fill('Synthetic shelf');
  await form.locator('[type=submit]').click();
  await expect(form.locator('.board-save-error h2')).toHaveText(en.boardSaveUi.projectFailed);
  await expect(form.locator('.board-save-error h2')).toBeFocused();
  expect(state.planWrites).toHaveLength(0);
  state.groupError = false;
  await form.getByRole('button', { name: en.boardSaveUi.retrySave }).click();
  await expect(form.locator('h1')).toHaveText(en.boardSaveUi.savedTitle);
  expect(state.groupWrites).toEqual([{ name: 'My plans' }, { name: 'My plans' }]);
  expect(state.planWrites).toHaveLength(1);
});

test('sheet update confirmation preserves loaded mixed formats, material details and the saved ID', async ({ page }) => {
  const state = await setup(page, { plans: [original] });
  await openSave(page, en, true);
  const form = page.locator('.board-save'), submit = form.getByRole('button', { name: en.workflow.updatePlan, exact: true });
  await submit.click();
  await expect(page.getByRole('alertdialog')).toContainText('Synthetic shelf');
  await page.keyboard.press('Escape');
  await expect(submit).toBeFocused();
  expect(state.planWrites).toHaveLength(0);
  await submit.click();
  await page.getByRole('alertdialog').getByRole('button', { name: en.ui.updateExistingPlan, exact: true }).click();
  await expect(form.locator('h1')).toBeFocused();
  expect(state.groupWrites).toHaveLength(0);
  expect(state.planWrites).toHaveLength(1);
  expect(state.planWrites[0]).toMatchObject({
    method: 'PUT', path: '/api/sheet-projects/edit-sheet',
    body: {
      stock_options: stock, sheet_thickness: 18, material_type: 'Synthetic birch',
      product: { details: original.product.details }, optimization_result: mixed,
      parts_data: original.parts_data,
    },
  });
  await expect(form.locator('a.btn-order')).toHaveAttribute('href', '/sheet-cutting/plan/edit-sheet');
});

test('leaving sheet save during project creation prevents an unsent plan write', async ({ page }) => {
  const state = await setup(page, { groups: [], groupGate: deferred() });
  await openSave(page);
  await page.locator('#plan-name').fill('Synthetic shelf');
  await page.locator('.board-save [type=submit]').click();
  await expect.poll(() => state.groupWrites.length).toBe(1);
  await page.locator('.app-wordmark').click();
  await expect(page.locator('.hp-h1')).toBeVisible();
  state.groupGate.release();
  await page.getByRole('link', { name: /Sheet cutting/ }).first().click();
  await expect(page.locator('#sheet-thickness')).toBeVisible();
  expect(state.planWrites).toHaveLength(0);
});
