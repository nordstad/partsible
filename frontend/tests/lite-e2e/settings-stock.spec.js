import { expect, test } from '@playwright/test';

test('Lite saves stock defaults locally and uses them in new plans', async ({ page }) => {
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Product catalogue' })).toBeVisible();
  const lengths = page.locator('#board-lengths input');
  await lengths.first().fill('3100');
  await page.getByRole('button', { name: 'Add stock length' }).click();
  await lengths.last().fill('6100');
  await page.locator('#kerf').fill('2');
  await page.getByRole('button', { name: 'Add sheet size' }).click();
  await expect(page.getByLabel('Sheet width in millimetres, size 1')).toBeFocused();
  await page.getByLabel('Sheet width in millimetres, size 1').fill('1220');
  await expect(page.getByLabel('Sheet width in millimetres, size 1')).toHaveValue('1220');
  await page.getByLabel('Sheet height in millimetres, size 1').fill('2440');
  await expect(page.getByLabel('Sheet height in millimetres, size 1')).toHaveValue('2440');
  await page.locator('#settings-sheet-kerf').fill('4');
  await expect(page.getByLabel('Sheet width in millimetres, size 1')).toHaveValue('1220');
  await expect(page.getByLabel('Sheet height in millimetres, size 1')).toHaveValue('2440');
  await expect(page.locator('#settings-sheet-kerf')).toHaveValue('4');
  const save = page.getByRole('button', { name: 'Save settings' });
  await save.click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible({ timeout: 120000 });
  await page.reload();
  await expect(lengths.last()).toHaveValue('6100');
  await expect(page.getByLabel('Sheet height in millimetres, size 1')).toHaveValue('2440');

  await page.goto('/#/cutting');
  await expect(page.getByLabel('Board length in millimetres, row 1')).toHaveValue('3100');
  await expect(page.locator('#saw-kerf')).toHaveValue('2');
  await page.goto('/#/sheet-cutting');
  await expect(page.locator('#sheet-width-sheet_1')).toHaveValue('1220');
  await expect(page.locator('#sheet-kerf')).toHaveValue('4');

  await page.goto('/#/settings');
  await page.getByRole('button', { name: /remove.*size 1/i }).click();
  await expect(page.getByRole('button', { name: 'Add sheet size' })).toBeFocused();
  await page.locator('#settings-sheet-kerf').fill('');
  await expect(page.locator('#settings-sheet-kerf')).toHaveValue('');
  await save.click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('#settings-sheet-kerf')).toHaveValue('');
  await page.goto('/#/sheet-cutting');
  await expect(page.locator('#sheet-width-sheet_1')).toHaveValue('1200');
  await expect(page.locator('#sheet-height-sheet_1')).toHaveValue('2500');
  await expect(page.locator('#sheet-kerf')).toHaveValue('3');
});
