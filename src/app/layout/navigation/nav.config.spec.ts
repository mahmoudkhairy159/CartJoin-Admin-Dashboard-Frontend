import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { CURRENCY_PERMISSIONS } from '@features/currencies/currencies.permissions';
import {
  COLOR_PERMISSIONS,
  CONFIG_PERMISSIONS,
  TAG_PERMISSIONS,
} from '@features/core/core.permissions';
import { FEATURE_FLAG_PERMISSIONS } from '@features/feature-flags/feature-flags.permissions';
import { PLATFORM_SETTINGS_PERMISSIONS } from '@features/platform-settings/platform-settings.permissions';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { NAV_ITEMS } from './nav.config';

describe('NAV_ITEMS tenancy information architecture', () => {
  it('keeps Tenants, Branches and Tenant Admins together under Tenancy', () => {
    const tenancy = NAV_ITEMS.find((item) => item.label === 'nav.tenancy');

    expect(tenancy?.children?.map((item) => item.route)).toEqual([
      '/tenants',
      '/tenant-branches',
      '/tenant-admins',
    ]);
    expect(tenancy?.children?.find((item) => item.route === '/tenant-admins')?.permission)
      .toBe(TENANT_ADMIN_PERMISSIONS.show);
  });

  it('exposes neither a Tenant Administration group nor Tenant Roles', () => {
    const allItems = NAV_ITEMS.flatMap((item) => [item, ...(item.children ?? [])]);

    expect(allItems.some((item) => item.label === 'nav.tenantAdministration')).toBe(false);
    expect(allItems.some((item) => item.route === '/tenant-roles')).toBe(false);
  });

  it('places reference configuration screens under the Configurations group', () => {
    const configurations = NAV_ITEMS.find((item) => item.label === 'nav.configurations');

    expect(configurations?.children?.map((item) => item.route)).toEqual([
      '/currencies',
      '/configs',
      '/platform-settings',
      '/feature-flags',
      '/tags',
      '/colors',
    ]);
    expect(configurations?.children?.find((item) => item.route === '/currencies')?.permission)
      .toBe(CURRENCY_PERMISSIONS.show);
    expect(configurations?.children?.find((item) => item.route === '/configs')?.permission)
      .toBe(CONFIG_PERMISSIONS.show);
    expect(configurations?.children?.find((item) => item.route === '/platform-settings')?.permission)
      .toBe(PLATFORM_SETTINGS_PERMISSIONS.show);
    expect(configurations?.children?.find((item) => item.route === '/feature-flags')?.permission)
      .toBe(FEATURE_FLAG_PERMISSIONS.show);
    expect(configurations?.children?.find((item) => item.route === '/tags')?.permission)
      .toBe(TAG_PERMISSIONS.show);
    expect(configurations?.children?.find((item) => item.route === '/colors')?.permission)
      .toBe(COLOR_PERMISSIONS.show);
  });

  it('keeps Taxes and Users under the Platform group', () => {
    const platform = NAV_ITEMS.find((item) => item.label === 'nav.platform');

    expect(platform?.children?.map((item) => item.route)).toEqual(['/taxes', '/users']);
    expect(platform?.children?.find((item) => item.route === '/taxes')?.permission)
      .toBe(TAX_PERMISSIONS.show);
    const users = platform?.children?.find((item) => item.route === '/users');
    expect(users?.label).toBe('nav.users');
    expect(users?.permission).toBe(USERS_PERMISSIONS.show);
  });
});
