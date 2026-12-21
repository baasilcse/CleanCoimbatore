import { expect, test, type Page, type TestInfo } from '@playwright/test';

async function login(
  page: Page,
  role: 'citizen' | 'employee' | 'admin',
  name: string,
) {
  await page.goto('/login/' + role);
  await page
    .getByRole('button', { name: 'Continue as ' + name, exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp('/' + role + '$'));
}
async function capture(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(name + '.png');
  await page.screenshot({ path, animations: 'disabled' });
  await info.attach(name, { path, contentType: 'image/png' });
}
async function toReview(page: Page) {
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Location', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Review', exact: true }),
  ).toBeVisible();
}
async function reviewReport(page: Page, id: string) {
  await page.goto('/admin/complaints/' + id);
  const begin = page.getByRole('button', { name: 'Begin review', exact: true });
  if (await begin.count()) {
    await begin.click();
    await expect(
      page.getByRole('button', { name: 'Save review details' }),
    ).toBeVisible();
  }
}
async function assignNorth(page: Page, button = 'Assign task') {
  await page.getByRole('button', { name: button, exact: true }).click();
  await page.getByLabel('Available crew').selectOption('north');
  await page.getByLabel('Available vehicle').selectOption('VAN-01');
  if (button === 'Reassign work')
    await page
      .getByLabel('Reason', { exact: true })
      .fill('Send a new crew assignment after the access check.');
  await page.getByRole('button', { name: 'Confirm assignment' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  const assignment = page.getByRole('region', { name: 'Assignment oversight' });
  await expect(assignment).toContainText(/T-\d+/);
  const text = await assignment.innerText();
  const id = text.match(/T-\d+/)?.[0];
  expect(id).toBeTruthy();
  return id!;
}
async function outcome(
  page: Page,
  action: 'Complete' | 'Report a problem',
  note: string,
) {
  await page.getByRole('button', { name: 'Start task' }).click();
  await page.getByRole('button', { name: action, exact: true }).click();
  if (action === 'Report a problem')
    await page.getByLabel('Blocking reason').selectOption('Access blocked');
  await page
    .getByLabel(action === 'Complete' ? 'Completion note' : 'Problem note', {
      exact: true,
    })
    .fill(note);
  if (action === 'Complete')
    await page
      .getByLabel('Public completion note (optional)')
      .fill('Cleared the waste at the street entrance.');
  await page.getByRole('button', { name: 'Review outcome' }).click();
  await page
    .getByRole('button', {
      name: action === 'Complete' ? 'Confirm completion' : 'Confirm problem',
    })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
}
async function verifyTiles(
  page: Page,
  expected: [number, number, number, number],
) {
  await page.goto('/admin');
  const labels = [
    'Open reports',
    'Distinct open issues',
    'Tasks needing attention',
    'Completed pickups',
  ];
  for (const [index, label] of labels.entries())
    await expect(
      page.getByRole('link', { name: new RegExp(label) }),
    ).toContainText(String(expected[index]));
}

test('T04 and T08: Lotus Street through three roles, one dispatch, independent receipts, counts and reset', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.getByRole('link', { name: /Open Citizen demo/ }).click();
  await page.getByRole('button', { name: 'Continue as Meena' }).click();
  await expect(
    page.getByRole('heading', { name: 'Hello, Meena' }),
  ).toBeVisible();
  await capture(page, info, 'citizen-phone');
  await page
    .getByRole('link', { name: 'Report missed pickup', exact: true })
    .click();
  await expect(page.getByLabel('Issue category')).toHaveValue(
    'Missed collection',
  );
  await page
    .getByLabel('What happened?')
    .fill('The morning truck missed our street today');
  await toReview(page);
  await expect(
    page.getByText('Needs verification', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Submit report' }).click();
  await expect(
    page.getByRole('heading', { name: 'R-107', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Switch role' }).click();
  await expect(
    page.getByRole('heading', { name: 'Choose a demo role' }),
  ).toBeVisible();
  // Ravi receives the assignment before any supervisor session exists.
  await login(page, 'employee', 'Ravi');
  await capture(page, info, 'employee-phone');
  const complaint = page.getByRole('link', { name: /Lotus Street.*Complaint/ });
  await expect(complaint).toHaveCount(1);
  const id = (await complaint.getAttribute('href'))!.split('/').at(-1)!;
  await complaint.click();
  await outcome(page, 'Complete', 'Cleared the waste at the street entrance.');
  await expect(page.getByText('Completion recorded.')).toBeVisible();
  for (const [name, own, other, stars] of [
    ['Meena', 'R-107', 'R-101', '5'],
    ['Arun', 'R-101', 'R-107', '4'],
  ]) {
    await login(page, 'citizen', name);
    await page.goto('/citizen/reports/' + own);
    await expect(page.getByRole('heading', { name: own })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Completion note' }),
    ).toBeVisible();
    await expect(
      page.getByText('Cleared the waste at the street entrance.').first(),
    ).toBeVisible();
    await page.getByLabel('Rating').selectOption(stars);
    await page.getByLabel('Comment (optional)').fill('Feedback from ' + name);
    await page.getByRole('button', { name: 'Save feedback' }).click();
    await expect(
      page.getByText(stars + ' / 5 stars · Submitted'),
    ).toBeVisible();
    await page.goto('/citizen/reports/' + other);
    await expect(
      page.getByRole('heading', { name: 'This page isn’t available' }),
    ).toBeVisible();
    if (name === 'Meena') {
      await page.goto('/citizen/reports/R-102');
      await expect(
        page.getByText('Submitted', { exact: true }).first(),
      ).toBeVisible();
    }
  }
  await page.goto('/inbox');
  await page.getByRole('button', { name: 'Mark all read' }).click();
  await expect(
    page.getByRole('link', { name: 'Inbox, 0 unread' }),
  ).toBeVisible();
  await login(page, 'admin', 'Priya');
  await page.setViewportSize({ width: 1440, height: 900 });
  await verifyTiles(page, [4, 4, 1, 1]);
  await capture(page, info, 'admin-desktop');
  await page.goto('/admin/complaints/R-107');
  await expect(page.getByText('Linked receipts: R-101, R-107.')).toBeVisible();
  const history = page.getByRole('region', { name: 'Assignment history' });
  await expect(history.getByRole('link')).toHaveCount(1);
  await expect(history.getByRole('link').first()).toContainText(id);
  await expect(
    page.getByText('Needs verification', { exact: true }),
  ).toBeVisible();
  await page.goto('/admin');
  await page.getByRole('link', { name: /Open reports/ }).click();
  await expect(page.getByRole('heading', { name: '4 reports' })).toBeVisible();
  await page.getByRole('link', { name: /R-102 · Lotus Street/ }).click();
  await page
    .getByRole('link', { name: 'Complaint queue', exact: true })
    .click();
  await expect(page).toHaveURL(/status=open/);
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Reset demo', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Reset demo', exact: true })
    .click();
  await login(page, 'admin', 'Priya');
  await verifyTiles(page, [5, 5, 1, 1]);
  await page.goto('/login/citizen');
  await expect(
    page.getByRole('button', { name: 'Continue as Meena' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Continue as Arun' }),
  ).toBeVisible();
});

test('T01: signed-out and cross-role URLs stay restricted on direct navigation and Back', async ({
  page,
}) => {
  await page.goto('/citizen/reports/R-101');
  await expect(page).toHaveURL(/\/$/);
  await login(page, 'citizen', 'Meena');
  await page.goto('/citizen/reports/R-103');
  await page.goto('/citizen/reports/R-101');
  await expect(
    page.getByRole('heading', { name: 'This page isn’t available' }),
  ).toBeVisible();
  await page.goto('/employee/tasks/T-203');
  await expect(
    page.getByText('The gate was locked', { exact: false }),
  ).toHaveCount(0);
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'Choose a demo role' }),
  ).toBeVisible();
  await login(page, 'employee', 'Nila');
  await page.goto('/employee/tasks/T-201');
  await expect(
    page.getByRole('heading', { name: 'This page isn’t available' }),
  ).toBeVisible();
  await page.goto('/employee/tasks/T-203');
  await expect(
    page.getByText('The gate was locked', { exact: false }),
  ).toBeVisible();
  await page.goto('/this-url-does-not-exist');
  await expect(
    page.getByRole('heading', { name: 'We couldn’t find that page' }),
  ).toBeVisible();
});

test('T02 and T03: validation, location fallback, retry, single receipt and photo expiry', async ({
  page,
}) => {
  await login(page, 'admin', 'Priya');
  await page.goto('/admin/settings');
  await page.getByLabel('Fail the next write once').check();
  await page.getByLabel('Demo location unavailable').check();
  await expect(page.getByLabel('Demo location unavailable')).toBeEnabled();
  await login(page, 'citizen', 'Meena');
  await page.goto('/citizen/report');
  await page.getByLabel('Issue category').selectOption('Missed collection');
  const description = page.getByLabel('What happened?');
  const next = page.getByRole('button', { name: 'Continue', exact: true });
  await description.fill('x'.repeat(9));
  await next.click();
  await expect(page.getByText('Enter 10–500 characters.')).toBeVisible();
  await expect(description).toBeFocused();
  await description.fill('x'.repeat(501));
  await next.click();
  await expect(page.getByText('Enter 10–500 characters.')).toBeVisible();
  await description.fill('x'.repeat(10));
  await page.getByLabel('Service date').fill('2026-10-13');
  await next.click();
  await expect(
    page.getByText('Choose a service date on or before the demo date.'),
  ).toBeVisible();
  await page.getByLabel('Service date').fill('2026-10-12');
  const photo = page.getByLabel('Optional photo');
  await photo.setInputFiles({
    name: 'bad.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('sample'),
  });
  await expect(
    page.getByText('Choose a JPEG, PNG or WebP photo.'),
  ).toBeVisible();
  await photo.setInputFiles({
    name: 'big.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await expect(page.getByText('Choose a photo up to 5 MB.')).toBeVisible();
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/wIAAgMBApWl8uoAAAAASUVORK5CYII=',
    'base64',
  );
  await photo.setInputFiles({
    name: 'demo.png',
    mimeType: 'image/png',
    buffer: pixel,
  });
  await expect(page.getByAltText('Selected photo preview')).toBeVisible();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByAltText('Selected photo preview')).toHaveCount(0);
  await photo.setInputFiles({
    name: 'demo.png',
    mimeType: 'image/png',
    buffer: pixel,
  });
  await next.click();
  await page.getByRole('button', { name: 'Use demo location' }).click();
  await expect(
    page.getByText('Demo location is unavailable', { exact: false }),
  ).toBeVisible();
  await next.click();
  await expect(page.getByText('Choose a street or stop.')).toBeVisible();
  await expect(page.getByText('Map preview unavailable')).toBeVisible();
  await page
    .getByRole('list', { name: 'Available streets' })
    .getByRole('button', { name: 'Lotus Street' })
    .click();
  await expect(
    page
      .getByRole('list', { name: 'Available streets' })
      .getByRole('button', { name: /Lotus Street/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(description).toHaveValue('x'.repeat(10));
  await description.fill('x'.repeat(500));
  await toReview(page);
  await page.getByRole('button', { name: 'Submit report' }).click();
  await expect(
    page.getByText('We couldn’t save this change. Try again.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry submit' }).dblclick();
  await expect(page.getByRole('heading', { name: 'R-107' })).toBeVisible();
  await expect(page.getByAltText('Report attachment')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Photo preview expired')).toBeVisible();
  await page.goto('/citizen/reports');
  await expect(page.getByRole('link', { name: /R-107/ })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /R-108/ })).toHaveCount(0);
});

test('T05: each missed-pickup schedule state is reviewable', async ({
  page,
}) => {
  for (const [street, label] of [
    ['park', 'Recorded complete'],
    ['lake', 'Upcoming'],
    ['mill', 'No schedule found'],
  ]) {
    await login(page, 'citizen', 'Meena');
    await page.goto('/citizen/report?missed=' + street + '&date=2026-10-12');
    await page
      .getByLabel('What happened?')
      .fill('Scheduled collection appears to have been missed.');
    await toReview(page);
    await expect(page.getByText(label, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Submit report' }).click();
    await expect(page.getByRole('heading', { name: /^R-\d+$/ })).toBeVisible();
    const receipt = (await page
      .getByRole('heading', { name: /^R-\d+$/ })
      .textContent())!;
    await login(page, 'admin', 'Priya');
    await reviewReport(page, receipt);
    await expect(page.getByText(label, { exact: true })).toBeVisible();
    if (street === 'park')
      await expect(
        page.getByText('The resident disputes a recorded pickup.', {
          exact: false,
        }),
      ).toBeVisible();
    await expect(
      page.getByText('Assigned', { exact: true }).first(),
    ).toBeVisible();
  }
});

test('T06: block a task, review the staff reason and reassign without exposing the note', async ({
  page,
}) => {
  await login(page, 'employee', 'Ravi');
  await page.goto('/employee/tasks/T-201');
  await outcome(
    page,
    'Report a problem',
    'Staff note: private sample key location by the gate.',
  );
  await expect(page.getByText('Problem sent to the supervisor.')).toBeVisible();
  await page.goto('/employee/history');
  await expect(page.getByRole('link', { name: /T-201/ })).toContainText(
    'Access blocked',
  );
  await login(page, 'citizen', 'Arun');
  await page.goto('/citizen/reports/R-104');
  await expect(
    page.getByText('The collection team reported an access problem.').first(),
  ).toBeVisible();
  await expect(
    page.getByText('private sample key', { exact: false }),
  ).toHaveCount(0);
  await login(page, 'admin', 'Priya');
  await page.goto('/inbox');
  await expect(
    page.getByText('T-201 needs attention · Access blocked'),
  ).toBeVisible();
  await page.goto('/admin/complaints/R-104');
  await expect(
    page.getByText('private sample key', { exact: false }),
  ).toBeVisible();
  const assigned = await assignNorth(page, 'Reassign work');
  expect(assigned).not.toBe('T-201');
  await expect(
    page.getByRole('link', { name: /T-201 · North crew/ }),
  ).toContainText('Blocked');
});

test('T07: edit schedule, reject overlaps, reorder two pending stops and verify employee and citizen views', async ({
  page,
}) => {
  await login(page, 'admin', 'Priya');
  await page.goto('/admin/schedules');
  await page.getByRole('button', { name: /Lotus Street/ }).click();
  await page.getByRole('button', { name: 'Edit visit' }).click();
  await page.getByLabel('Start time').fill('07:55');
  await page.getByLabel('End time').fill('08:05');
  await page.getByRole('button', { name: 'Save visit' }).click();
  await expect(
    page.getByText('This window overlaps another booking', { exact: false }),
  ).toBeVisible();
  await page.getByLabel('Start time').fill('12:00');
  await page.getByLabel('End time').fill('13:00');
  await page.getByRole('button', { name: 'Save visit' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await reviewReport(page, 'R-102');
  const id = await assignNorth(page);
  await page.goto('/admin/routes');
  const order = page.getByRole('list', { name: 'Sample route order' });
  await expect(order).toContainText('T-201');
  await expect(order).toContainText(id);
  await page.getByRole('button', { name: 'Move ' + id + ' up' }).click();
  await page.getByRole('button', { name: 'Move ' + id + ' up' }).click();
  await page.getByRole('button', { name: 'Save stop order' }).click();
  await expect(
    page.getByRole('button', { name: 'Save stop order' }),
  ).toBeDisabled();
  const reordered = await order.getByRole('listitem').allTextContents();
  await page.reload();
  expect(await order.getByRole('listitem').allTextContents()).toEqual(
    reordered,
  );
  await login(page, 'employee', 'Ravi');
  await page.goto('/employee/route');
  const employee = page.getByRole('list', { name: 'Ordered stops' });
  const moves = await employee.getByRole('listitem').allTextContents();
  expect(moves.findIndex((text) => text.includes(id))).toBeLessThan(
    moves.findIndex((text) => text.includes('T-201')),
  );
  await page.goto('/employee/schedule');
  await expect(page.getByRole('link', { name: /Lotus Street/ })).toContainText(
    '12:00–13:00',
  );
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.getByText('No street visits scheduled')).toBeVisible();
  await login(page, 'citizen', 'Meena');
  await expect(
    page.getByText(/Lotus Street · 12 Oct 2026 · 12:00–13:00/),
  ).toBeVisible();
});
