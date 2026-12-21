import { expect, test, type Page } from '@playwright/test';

async function enter(page: Page, role: string, account: string) {
  await page.goto('/login/' + role);
  await page.getByRole('button', { name: 'Continue as ' + account }).click();
  await expect(page).toHaveURL(new RegExp('/' + role + '$'));
}
test('account flows, keyboard dialog, navigation drawer and responsive layouts', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const noOverflow = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/');
  const reset = page.getByRole('button', { name: 'Reset demo', exact: true });
  await reset.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Reset demo?' }),
  ).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('button', { name: 'Reset demo', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    dialog.getByRole('button', { name: 'Close dialog' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(reset).toBeFocused();
  await noOverflow();
  await page.goto('/register');
  await page.getByLabel('Fictional display name').fill('P');
  await page.getByRole('button', { name: 'Create demo account' }).click();
  await expect(
    page.getByText('Enter a fictional display name of 2–40 characters.'),
  ).toBeVisible();
  await page.getByLabel('Fictional display name').fill('Pavi');
  await page.getByLabel('Service area').selectOption('East');
  await page.getByRole('button', { name: 'Create demo account' }).click();
  await expect(page.getByText('No reports yet')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Hello, Pavi' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Profile', exact: true }).click();
  await page.getByLabel('Display name').fill('Pavi Demo');
  await page.getByLabel('Receive in-app alerts').uncheck();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('heading', { name: 'Pavi Demo' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Display name')).toHaveValue('Pavi Demo');
  await expect(page.getByLabel('Receive in-app alerts')).not.toBeChecked();
  await page.getByRole('link', { name: 'Rewards', exact: true }).click();
  await expect(page.getByText('0 demo points')).toBeVisible();
  await page.goto('/citizen/report');
  await page
    .getByLabel('What happened?')
    .fill('A long description ' + 'x'.repeat(480));
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('dialog').getByText('Discard this report?'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('What happened?')).toHaveValue(
    /A long description/,
  );
  await noOverflow();
  await page.addStyleTag({ content: ':root { font-size: 22px }' });
  await noOverflow();
  await page.getByLabel('What happened?').focus();
  await page.setViewportSize({ width: 360, height: 400 });
  await expect(page.getByLabel('What happened?')).toBeFocused();
  await expect(
    page.getByRole('navigation', { name: 'Citizen navigation' }),
  ).toBeHidden();
  await page
    .getByRole('button', { name: 'Continue', exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole('button', { name: 'Continue', exact: true }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 768, height: 1024 });
  await enter(page, 'admin', 'Priya');
  const menu = page.getByRole('button', { name: 'Open admin menu' });
  await expect(menu).toBeVisible();
  await menu.click();
  await page
    .getByRole('dialog')
    .getByRole('link', { name: 'Analytics', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Service analytics' }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByLabel('Service area').selectOption('North');
  await expect(page.getByText('Complaints by category')).toBeVisible();
  await noOverflow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    page.getByRole('navigation', { name: 'Admin navigation' }),
  ).toBeVisible();
  for (const name of [
    'Overview',
    'Complaints',
    'Employees',
    'Vehicles',
    'Schedules',
    'Monitoring',
    'Routes',
    'Analytics',
    'Settings',
  ]) {
    await page
      .getByRole('navigation', { name: 'Admin navigation' })
      .getByRole('link', { name, exact: true })
      .click();
    await expect(page.locator('main h1')).toBeVisible();
    await noOverflow();
  }
  expect(errors).toEqual([]);
});

test('management forms, unavailable vehicles, slow load and safe storage recovery', async ({
  page,
}) => {
  await enter(page, 'admin', 'Priya');
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add employee' }).click();
  await page.getByLabel('Fictional employee name').fill('Asha');
  await page.getByLabel('Crew', { exact: true }).selectOption('north');
  await page.getByRole('button', { name: 'Save employee' }).click();
  await expect(page.getByRole('heading', { name: 'Asha' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit employee' }).click();
  await page.getByLabel('Fictional employee name').fill('Asha Demo');
  await page.getByRole('button', { name: 'Save employee' }).click();
  await expect(page.getByRole('heading', { name: 'Asha Demo' })).toBeVisible();
  await page.goto('/admin/vehicles');
  await page.getByRole('button', { name: 'Add vehicle' }).click();
  await page.getByLabel('Vehicle ID').fill('VAN-01');
  await page.getByLabel('Capacity (kg)').fill('0');
  await page.getByLabel('Crew', { exact: true }).selectOption('north');
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await expect(
    page.getByText('Enter a unique vehicle ID', { exact: false }),
  ).toBeVisible();
  await page.getByLabel('Vehicle ID').fill('VAN-05');
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await expect(
    page.getByText('Enter a positive capacity', { exact: false }),
  ).toBeVisible();
  await page.getByLabel('Capacity (kg)').fill('450');
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await expect(page.getByRole('heading', { name: 'VAN-05' })).toBeVisible();
  await page.getByRole('button', { name: /VAN-01 · North crew/ }).click();
  await page.getByRole('button', { name: 'Edit vehicle' }).click();
  await page.getByLabel('Available for assignments').uncheck();
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await expect(page.getByRole('link', { name: /Inspect T-/ })).toBeVisible();
  await page.getByRole('link', { name: /Inspect T-/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Service monitoring' }),
  ).toBeVisible();
  await page.goto('/admin/settings');
  await page.getByLabel('Working app name').fill('CleanCoimbatore Demo');
  await page.getByLabel('Default area for new citizens').selectOption('South');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(
    page.getByRole('link', { name: 'CleanCoimbatore Demo', exact: true }),
  ).toBeVisible();
  await page.getByLabel('No available vehicles').check();
  await page.getByLabel('Slow demo loads').check();
  await expect(page.getByLabel('Slow demo loads')).toBeEnabled();
  await page.goto('/admin/complaints/R-101');
  await expect(page.getByText('Loading demo records…')).toBeVisible();
  await expect(
    page.getByText('No eligible crew and vehicle are available for this area.'),
  ).toBeVisible();
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Restore default scenario' }).click();
  await expect(
    page.getByRole('button', { name: 'Restore default scenario' }),
  ).toBeEnabled();
  await page.goto('/register');
  await expect(page.getByLabel('Service area')).toHaveValue('South');
  await page.evaluate(() => {
    localStorage.setItem('other-app', 'keep');
    localStorage.setItem('waste.ui.v1', '{corrupt');
  });
  await page.goto('/');
  await expect(
    page.getByText('Saved demo data could not be read.', { exact: false }),
  ).toBeVisible();
  await page
    .getByRole('alert')
    .getByRole('button', { name: 'Reset demo' })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Reset demo', exact: true })
    .click();
  expect(await page.evaluate(() => localStorage.getItem('other-app'))).toBe(
    'keep',
  );
  await expect(
    page.getByText('Saved demo data could not be read.', { exact: false }),
  ).toHaveCount(0);
});
