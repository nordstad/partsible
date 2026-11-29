import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';

const model = {
  boards: [{ name: 'Front rail', length: 500, width: 95, thickness: 45, quantity: 2, cad_id: 'rail-id' }],
  sheets: [{ name: 'Back', length: 800, width: 400, thickness: 18, quantity: 1 }, { name: 'Seat', length: 800, width: 400, thickness: 18, quantity: 1 }],
};
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
const setup = async (page, overrides = {}) => {
  const calls = [], writes = [], errors = [], groups = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  let groupFailure = !!overrides.projectFailure, sheetFailure = !!overrides.sheetFailure, lookupFailure = !!overrides.lookupFailure;
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('auth_token', 'synthetic-hardening');
    localStorage.setItem('partsible_language', 'en-GB');
  });
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, '');
    calls.push({ path, method: request.method(), body: request.postData() });
    if (path === '/api/step-cutlist') {
      if (overrides.read) return overrides.read(route);
      return route.fulfill({ json: model });
    }
    if (['/api/cutting-plans', '/api/sheet-optimization'].includes(path)) return route.fulfill({ json: path.includes('cutting-plans') ? { cut_list: [], board_lengths_used: [] } : { sheets: [], total_sheets: 0 } });
    if (request.method() !== 'GET') {
      writes.push({ path, body: request.postDataJSON() });
      if (path === '/api/project-groups') {
        if (overrides.create) return overrides.create(route);
        const group = { id: 'created', name: request.postDataJSON().name };
        groups.push(group);
        return route.fulfill({ json: group });
      }
      if (path === '/api/sheet-projects' && sheetFailure) { sheetFailure = false; return route.fulfill({ status: 503, json: { detail: 'Synthetic sheet save failed' } }); }
      if (['/api/projects', '/api/sheet-projects'].includes(path)) return route.fulfill({ json: { ...request.postDataJSON(), id: `saved-${writes.length}` } });
      return route.fulfill({ status: 409, json: { detail: 'Unexpected write blocked' } });
    }
    if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'synthetic', email: 'review@example.invalid' } });
    if (path === '/api/settings') return route.fulfill({ json: { preferred_language: 'en-GB', default_board_lengths: [3600], default_saw_blade_width: 7 } });
    if (path === '/api/project-groups') {
      if (groupFailure) { groupFailure = false; return route.fulfill({ status: 503, json: {} }); }
      return route.fulfill({ json: groups });
    }
    if (path === '/api/projects') {
      if (lookupFailure) { lookupFailure = false; return route.fulfill({ status: 503, json: {} }); }
      return route.fulfill({ json: [{ id: 'historical', name: 'Different job in oak', project_group_id: 'a', board_width: 95, board_thickness: 45 }] });
    }
    if (path === '/api/catalogue') return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: [] });
  });
  await page.goto('/model-cutlist');
  return { calls, writes, errors };
};
const upload = async page => {
  await page.locator('input[type=file]').setInputFiles({ name: 'synthetic.step', mimeType: 'application/step', buffer: Buffer.from('synthetic import') });
  await page.getByRole('button', { name: 'Read the model', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cutlists found', exact: true })).toBeVisible();
};
const calculate = async page => {
  await page.getByRole('button', { name: 'Calculate plans', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Name and save', exact: true })).toBeEnabled();
};
const saveStep = async page => {
  await upload(page); await calculate(page);
  await page.getByRole('button', { name: 'Name and save', exact: true }).click();
};

test('file removal retires a pending extraction and leaves the empty import state', async ({ page }) => {
  const gate = deferred();
  await setup(page, { read: async route => { await gate.promise; return route.fulfill({ json: model }); } });
  await page.locator('input[type=file]').setInputFiles({ name: 'late.step', mimeType: 'application/step', buffer: Buffer.from('synthetic') });
  const request = page.waitForRequest('**/api/step-cutlist');
  await page.getByRole('button', { name: 'Read the model', exact: true }).click();
  await request;
  await page.getByRole('button', { name: 'Remove file' }).click();
  const response = page.waitForResponse('**/api/step-cutlist');
  gate.resolve(); await response;
  await expect(page.getByRole('button', { name: 'Read the model', exact: true })).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'Cutlists found', exact: true })).toHaveCount(0);
});

test('existing same-size work is opt-in and cancellation sends no replacement write', async ({ page }) => {
  const state = await setup(page);
  await saveStep(page);
  await page.getByLabel('Project', { exact: true }).selectOption('a');
  const target = page.getByRole('combobox', { name: /^Board 45 × 95 mm/ });
  await expect(target).toHaveValue('');
  await target.selectOption('historical');
  await page.getByRole('button', { name: 'Save plans', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Different job in oak');
  expect(state.writes).toEqual([]);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save plans', exact: true })).toBeFocused();
  await page.getByLabel('Project', { exact: true }).selectOption('b');
  await expect(page.getByRole('option', { name: 'Different job in oak' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save plans', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cutlists saved' })).toBeFocused();
  expect(state.writes.every(write => write.body.project_group_id === 'b')).toBe(true);
  expect(state.calls.filter(call => call.method === 'PUT')).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('project and historical-plan read failures have separate retry and focus recovery', async ({ page }) => {
  await setup(page, { projectFailure: true, lookupFailure: true });
  await saveStep(page);
  await expect(page.getByText('Projects could not be loaded. Try again before saving.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save plans', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Try loading projects again' }).click();
  await expect(page.getByLabel('Project', { exact: true })).toBeFocused();
  await page.getByLabel('Project', { exact: true }).selectOption('a');
  await expect(page.getByText('Existing plans could not be loaded. Retry before saving.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save plans', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: en.recoveryUi.retry, exact: true }).click();
  await expect(page.locator('.model-replacements select').first()).toBeFocused();
});

test('negative prices block calculation and reveal field-linked correction', async ({ page }) => {
  const state = await setup(page);
  await upload(page);
  const board = page.locator('.model-settings-grid > section').first();
  await board.getByRole('button', { name: /^Prices/ }).click();
  const price = board.getByRole('textbox', { name: /Price per metre.*3600/ });
  await price.fill('-50');
  await page.getByRole('button', { name: 'Calculate plans', exact: true }).click();
  await expect(price).toBeFocused();
  await expect(price).toHaveAttribute('aria-invalid', 'true');
  await expect(price).toHaveAccessibleDescription('Enter a finite price of zero or more, or leave it blank.');
  expect(state.calls.filter(call => call.path.includes('cutting-plans'))).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('partial save locks successful rows and retries only failed writes without another solve', async ({ page }) => {
  const state = await setup(page, { sheetFailure: true });
  await saveStep(page);
  await page.getByRole('button', { name: 'Save plans', exact: true }).click();
  await expect(page.getByText(/Synthetic sheet save failed/)).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Plan name · Board/ })).toBeDisabled();
  await expect(page.getByLabel('Project', { exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Retry failed saves' }).click();
  await expect(page.getByRole('heading', { name: 'Cutlists saved' })).toBeFocused();
  expect(state.writes.filter(write => write.path === '/api/project-groups')).toHaveLength(1);
  expect(state.writes.filter(write => write.path === '/api/projects')).toHaveLength(1);
  expect(state.writes.filter(write => write.path === '/api/sheet-projects')).toHaveLength(2);
  expect(state.calls.filter(call => ['/api/cutting-plans', '/api/sheet-optimization'].includes(call.path))).toHaveLength(2);
  expect(state.errors).toEqual([]);
});

test('leaving during project creation prevents subsequent unsent plan writes', async ({ page }) => {
  const gate = deferred();
  const state = await setup(page, { create: async route => { await gate.promise; return route.fulfill({ json: { id: 'late', name: 'Late project' } }); } });
  await saveStep(page);
  await page.getByRole('button', { name: 'Save plans', exact: true }).click();
  await expect(page.locator('.plan-steps button:enabled')).toHaveCount(0);
  await page.getByRole('link', { name: 'partsible', exact: true }).click();
  const response = page.waitForResponse(request => request.url().includes('/api/project-groups') && request.request().method() === 'POST');
  gate.resolve(); await response;
  expect(state.writes.filter(write => ['/api/projects', '/api/sheet-projects'].includes(write.path))).toEqual([]);
});

test('Plan alone retains edited board stock and kerf after standalone defaults load', async ({ page }) => {
  const state = await setup(page);
  await upload(page);
  const board = page.locator('.model-settings-grid > section').first();
  await board.getByRole('spinbutton', { name: /Board length.*row 1/ }).fill('2400');
  await board.getByRole('spinbutton', { name: /Cut width/ }).fill('2');
  await board.getByRole('button', { name: 'Plan alone', exact: true }).click();
  await expect(page).toHaveURL(/\/cutting$/);
  await expect(page.getByRole('spinbutton', { name: /Board length.*row 1/ })).toHaveValue('2400');
  await expect(page.locator('#saw-kerf')).toHaveValue('2');
  expect(state.writes).toEqual([]);
});

test('Plan alone retains named sheet rows, dimensions, kerf and rotation', async ({ page }) => {
  const state = await setup(page);
  await upload(page);
  const sheet = page.locator('.model-settings-grid > section').last();
  await sheet.getByRole('spinbutton', { name: /Sheet width/ }).fill('1111');
  await sheet.getByRole('spinbutton', { name: /Sheet height/ }).fill('2222');
  await sheet.getByRole('spinbutton', { name: /Cut width/ }).fill('4');
  await sheet.getByRole('checkbox', { name: 'Allow 90° rotation' }).uncheck();
  await sheet.getByRole('button', { name: 'Plan alone', exact: true }).click();
  await expect(page).toHaveURL(/\/sheet-cutting$/);
  await expect(page.locator('#sheet-width-sheet_1')).toHaveValue('1111');
  await expect(page.locator('#sheet-height-sheet_1')).toHaveValue('2222');
  await expect(page.locator('#sheet-kerf')).toHaveValue('4');
  await expect(page.getByRole('checkbox', { name: en.ui.allowRotation })).not.toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Name, item 1', exact: true })).toHaveValue('Back');
  await expect(page.getByRole('textbox', { name: 'Name, item 2', exact: true })).toHaveValue('Seat');
  expect(state.writes).toEqual([]);
});
