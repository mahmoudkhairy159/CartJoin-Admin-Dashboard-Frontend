import type { JsonObject } from '@cartjoin/dashboard-core/json-value-editor';
import { expect, test } from '@playwright/test';

import { envelope, installApiMocks, paginated, seedCredential } from './support/mock-backend';

test('broadcast sends a scoped link and legacy edit preserves typed extra data across reload', async ({
  page,
}) => {
  test.slow();
  seedCredential(page);
  installApiMocks(page);

  let storedData: JsonObject = {
    reference: '0012',
    priority: 2,
    delivery: { visible: false, note: null },
  };
  let campaignPayload: Record<string, unknown> | undefined;
  let requestKey: string | undefined;
  const record = {
    id: 9001,
    title: 'Maintenance',
    message: 'Tonight at 22:00 UTC',
    channel: 'database',
    status: 'sent',
    created_at: '2026-11-20T12:00:00Z',
    user_type: 1,
  };

  await page.route('**/api/admin/v1/me/notifications**', (route) => route.fulfill(paginated([])));
  await page.route('**/api/admin/v1/notifications?*', (route) =>
    route.fulfill(paginated([record])),
  );
  await page.route('**/api/admin/v1/notifications/statistics/overview', (route) =>
    route.fulfill(envelope({ total: 1, sent: 1, pending: 0, failed: 0, read: 0, unread: 1 })),
  );
  await page.route('**/api/admin/v1/notifications/send-notification', (route) => {
    if (route.request().method() !== 'POST') {
      return route.fallback();
    }
    campaignPayload = route.request().postDataJSON();
    requestKey = route.request().headers()['idempotency-key'];
    return route.fulfill(envelope({ recipients_count: 1 }));
  });
  await page.route('**/api/admin/v1/notifications/9001**', (route) => {
    const request = route.request();
    if (request.method() === 'PUT') {
      storedData = request.postDataJSON().data ?? storedData;
      return route.fulfill(envelope(record));
    }
    if (request.method() === 'GET') {
      const editing = new URL(request.url()).searchParams.get('include_data') === '1';
      return route.fulfill(envelope(editing ? { ...record, data: storedData } : record));
    }
    return route.fallback();
  });

  await page.goto('/notifications/broadcast');
  await page.getByRole('combobox', { name: 'Recipient kind' }).click();
  await page.getByRole('option', { name: 'Customer', exact: true }).click();
  await page.locator('[formcontrolname="title"]').fill(record.title);
  await page.locator('[formcontrolname="message"]').fill(record.message);

  await page.getByTestId('broadcast-audience-all').click();
  await page.locator('mat-select[formcontrolname="type"]').click();
  await page.getByRole('option', { name: 'System Announcement', exact: false }).click();
  await page.locator('[formcontrolname="actionUrl"]').fill('/account/orders');
  await page.getByTestId('broadcast-submit').click();
  await expect(page).toHaveURL(/\/notifications$/);
  expect(campaignPayload).toMatchObject({
    audience_mode: 'all',
    purpose: 'operational',
    channels: ['database'],
    data: { url: '/account/orders' },
  });
  expect(requestKey).toBeTruthy();

  const editor = page.locator('cj-json-value-editor');
  const delivery = editor.locator('.children');
  await page.goto('/notifications/9001/edit');
  const reference = editor.getByRole('textbox', { name: 'Value', exact: true }).first();
  await expect(reference).toHaveValue('0012');
  await editor.getByRole('button', { name: 'Object (2)' }).click();
  await expect(delivery.getByRole('switch')).not.toBeChecked();
  await delivery.getByRole('switch').check();
  await reference.fill('0013');
  await page.getByTestId('notification-edit-submit').click();
  await expect(page).toHaveURL(/\/notifications\/9001$/);
  expect(storedData).toEqual({
    reference: '0013',
    priority: 2,
    delivery: { visible: true, note: null },
  });

  await page.goto('/notifications/9001/edit');
  await expect(reference).toHaveValue('0013');
  await page.reload();
  await expect(reference).toHaveValue('0013', { timeout: 10_000 });
  await expect(editor.getByRole('textbox', { name: 'Value', exact: true }).nth(1)).toHaveValue('2');
  await editor.getByRole('button', { name: 'Object (2)' }).click();
  await expect(delivery.getByRole('switch')).toBeChecked();
  await expect(delivery.locator('.null-value')).toHaveText('Null');
});

test('personal inbox reads and dismisses a delivered notice using the current API contract', async ({
  page,
}) => {
  seedCredential(page);
  installApiMocks(page);
  let unread = 1;
  let dismissed = false;
  const inboxPath = '/api/admin/v1/me/notifications';
  await page.route('**' + inboxPath + '**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'POST') {
      unread = 0;
      dismissed ||= path.endsWith('/dismiss');
      return route.fulfill(envelope({ unread_count: unread }));
    }

    const items = dismissed
      ? []
      : [
          {
            id: 20,
            title: 'Local maintenance',
            message: 'Planned downtime',
            type: 'custom',
            channel: 'database',
            status: 'sent',
            is_read: unread === 0,
            created_at: '2026-11-24T12:00:00Z',
            action_url: '/orders/12',
          },
        ];
    return route.fulfill(
      envelope({
        items,
        unread_count: unread,
        pagination: {
          current_page: 1,
          last_page: 1,
          per_page: 15,
          total: items.length,
          from: items.length,
          to: items.length,
        },
      }),
    );
  });

  await page.goto('/notifications/inbox');
  const row = page.getByTestId('inbox-row-20');
  await expect(row.getByRole('link')).toHaveAttribute('href', '/orders/12');
  await expect(row).toHaveClass(/is-unread/);
  await row.getByRole('button', { name: /mark as read/i }).click();
  await expect(row).not.toHaveClass(/is-unread/);
  await page.reload();
  await expect(row).not.toHaveClass(/is-unread/);
  await row.getByRole('button', { name: /dismiss/i }).click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('inbox-mark-all')).toBeDisabled();
  await expect(row).toHaveCount(0);
});
