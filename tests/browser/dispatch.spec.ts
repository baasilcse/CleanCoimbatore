import { expect, test, type Page } from '@playwright/test';

async function login(page: Page, role: string, name: string) {
  await page.goto('/login/' + role);
  await page
    .getByRole('button', { name: 'Continue as ' + name, exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp('/' + role + '$'));
}
async function submitComplaint(
  page: Page,
  street = 'lotus',
  category = 'Missed collection',
  doubleClick = false,
) {
  await page.goto('/citizen/report?missed=' + street + '&date=2026-10-12');
  await page.getByLabel('Issue category').selectOption(category);
  await page
    .getByLabel('What happened?')
    .fill('The waste on this street needs collection.');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const submit = page.getByRole('button', { name: 'Submit report' });
  if (doubleClick) await submit.dblclick();
  else await submit.click();
  const receipt = page.getByRole('heading', { name: /^R-\d+$/ });
  await expect(receipt).toBeVisible();
  return (await receipt.textContent())!;
}
const oversight = (page: Page) =>
  page.getByRole('region', { name: 'Assignment oversight' });
const history = (page: Page) =>
  page.getByRole('region', { name: 'Assignment history' });

test('clear duplicate receipts share one crew task, while ambiguous complaints enter the oversight queue', async ({
  page,
}) => {
  await login(page, 'citizen', 'Meena');
  const first = await submitComplaint(page);
  await login(page, 'citizen', 'Arun');
  const duplicate = await submitComplaint(page);
  expect(duplicate).not.toBe(first);
  await expect(
    page.getByText('Assigned', { exact: true }).first(),
  ).toBeVisible();
  const ambiguous = await submitComplaint(page, 'lotus', 'Illegal dumping');
  await expect(
    page.getByText('Under review', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('Possible duplicate reports', { exact: false }),
  ).toHaveCount(0);
  await login(page, 'admin', 'Priya');
  await page.goto('/admin/complaints');
  const row = page.getByRole('link', {
    name: new RegExp(first + ' · Lotus Street'),
  });
  await expect(row).toContainText('North crew · VAN-01');
  await expect(row).toContainText('Automatic dispatch');
  await row.click();
  await expect(history(page).getByRole('link')).toHaveCount(1);
  const task = await history(page).getByRole('link').first().textContent();
  await page.goto('/admin/complaints/' + duplicate);
  expect(await history(page).getByRole('link').first().textContent()).toBe(
    task,
  );
  await page.goto('/admin/complaints/' + ambiguous);
  await expect(oversight(page)).toContainText(
    'Possible duplicate reports: R-102',
  );
  await expect(history(page).getByRole('link')).toHaveCount(0);
});

test('resource recovery retries one pending complaint and updates open citizen and crew tabs', async ({
  page,
  context,
}) => {
  await login(page, 'admin', 'Priya');
  await page.goto('/admin/settings');
  await page.getByLabel('No available vehicles').check();
  await expect(page.getByLabel('No available vehicles')).toBeEnabled();
  const resident = await context.newPage();
  await login(resident, 'citizen', 'Meena');
  const receipt = await submitComplaint(
    resident,
    'lake',
    'Missed collection',
    true,
  );
  await expect(
    resident.getByText('Awaiting assignment', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    resident.getByText('No eligible vehicle', { exact: false }),
  ).toHaveCount(0);
  const crew = await context.newPage();
  await login(crew, 'employee', 'Nila');
  const job = crew.getByRole('link', { name: /Lake Road.*Complaint/ });
  await expect(job).toHaveCount(0);
  await page.goto('/admin/complaints?status=Awaiting+assignment');
  await expect(
    page.getByRole('link', { name: new RegExp(receipt) }),
  ).toContainText('No eligible vehicle');
  await page.goto('/admin/settings');
  await page.getByLabel('No available vehicles').uncheck();
  await expect(job).toHaveCount(1);
  await expect(
    resident.getByText('Assigned', { exact: true }).first(),
  ).toBeVisible();
  await page.goto('/admin/complaints/' + receipt);
  await expect(history(page).getByRole('link')).toHaveCount(1);
  await expect(oversight(page)).toContainText('VAN-02');
  await resident.goto('/citizen/reports');
  await expect(
    resident.getByRole('link', { name: new RegExp(receipt) }),
  ).toHaveCount(1);
});

test('revocation rejects a stale completion, keeps the reason private and resumes only on release', async ({
  page,
  context,
}) => {
  await login(page, 'citizen', 'Meena');
  const receipt = await submitComplaint(page);
  const worker = await context.newPage();
  // Simulate a tab that did not receive the storage notification. The service
  // still has to reject the worker's pending completion.
  await worker.addInitScript(() =>
    window.addEventListener('storage', (event) => {
      if (event.key === 'waste.ui.v1') event.stopImmediatePropagation();
    }),
  );
  await login(worker, 'employee', 'Ravi');
  await worker.getByRole('link', { name: /Lotus Street.*Complaint/ }).click();
  await worker.getByRole('button', { name: 'Start task' }).click();
  await worker.getByRole('button', { name: 'Complete', exact: true }).click();
  await worker
    .getByLabel('Completion note', { exact: true })
    .fill('Sample completion note.');
  await worker.getByRole('button', { name: 'Review outcome' }).click();
  const oldUrl = worker.url();
  const admin = await context.newPage();
  await login(admin, 'admin', 'Priya');
  await admin.goto('/admin/complaints/' + receipt);
  await admin.getByRole('button', { name: 'Revoke assignment' }).click();
  await admin.getByRole('button', { name: 'Confirm revocation' }).click();
  await expect(
    admin.getByText('Enter a reason of 5–250 characters.'),
  ).toBeVisible();
  await admin
    .getByLabel('Reason', { exact: true })
    .fill('Internal permit check');
  await admin.getByRole('button', { name: 'Confirm revocation' }).click();
  await expect(history(admin)).toContainText('Revoked');
  await expect(
    page.getByText('On hold', { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText('Internal permit check')).toHaveCount(0);
  await worker.getByRole('button', { name: 'Confirm completion' }).click();
  await expect(
    worker.getByText('This assignment changed.', { exact: false }),
  ).toBeVisible();
  await worker.reload();
  await expect(
    worker.getByText('This assignment is no longer active.', { exact: false }),
  ).toBeVisible();
  await expect(worker.getByText('Internal permit check')).toHaveCount(0);
  await worker.goto('/employee');
  await expect(
    worker.getByRole('link', { name: /Lotus Street.*Complaint/ }),
  ).toHaveCount(0);
  await admin.goto('/admin/settings');
  await admin.getByLabel('No available vehicles').check();
  await admin.getByLabel('No available vehicles').uncheck();
  await expect(admin.getByLabel('No available vehicles')).toBeEnabled();
  await expect(
    page.getByText('On hold', { exact: true }).first(),
  ).toBeVisible();
  await admin.goto('/admin/complaints/' + receipt);
  await expect(history(admin).getByRole('link')).toHaveCount(1);
  await admin
    .getByRole('button', { name: 'Release hold', exact: true })
    .click();
  await admin.getByRole('button', { name: 'Release for dispatch' }).click();
  await expect(
    page.getByText('Assigned', { exact: true }).first(),
  ).toBeVisible();
  await expect(history(admin).getByRole('link')).toHaveCount(2);
  await worker.goto('/employee');
  const newJob = worker.getByRole('link', { name: /Lotus Street.*Complaint/ });
  await expect(newJob).toHaveCount(1);
  expect(oldUrl).not.toContain((await newJob.getAttribute('href'))!);
  await newJob.click();
  await worker.getByRole('button', { name: 'Start task' }).click();
  await expect(
    worker.getByRole('button', { name: 'Complete', exact: true }),
  ).toBeVisible();
  await admin.goto('/admin/vehicles');
  await admin.getByRole('button', { name: 'Add vehicle' }).click();
  await admin.getByLabel('Vehicle ID').fill('VAN-05');
  await admin.getByLabel('Capacity (kg)').fill('500');
  await admin.getByLabel('Crew', { exact: true }).selectOption('north');
  await admin.getByRole('button', { name: 'Save vehicle' }).click();
  await expect(admin.getByRole('dialog')).toBeHidden();
  await admin.goto('/admin/complaints/' + receipt);
  await admin.getByRole('button', { name: 'Reassign work' }).click();
  await admin.getByLabel('Available crew').selectOption('north');
  await admin.getByLabel('Available vehicle').selectOption('VAN-05');
  await admin
    .getByLabel('Reason', { exact: true })
    .fill('Use the replacement vehicle.');
  await admin.getByRole('button', { name: 'Confirm reassignment' }).click();
  await expect(oversight(admin)).toContainText('VAN-05');
  await expect(history(admin)).toContainText('Reassigned');
  await expect(history(admin).getByRole('link')).toHaveCount(3);
  await worker.getByRole('button', { name: 'Complete', exact: true }).click();
  await worker
    .getByLabel('Completion note', { exact: true })
    .fill('Cannot complete the superseded assignment.');
  await worker.getByRole('button', { name: 'Review outcome' }).click();
  await worker.getByRole('button', { name: 'Confirm completion' }).click();
  await expect(
    worker.getByText('This assignment changed.', { exact: false }),
  ).toBeVisible();
});
