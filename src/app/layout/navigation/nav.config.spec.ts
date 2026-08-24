import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { CURRENCY_PERMISSIONS } from '@features/currencies/currencies.permissions';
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

  it('places Currencies under the Configurations group and gates it by currencies.show', () => {
    const configurations = NAV_ITEMS.find((item) => item.label === 'nav.configurations');
    const currencies = configurations?.children?.find((item) => item.route === '/currencies');

    expect(currencies?.label).toBe('nav.currencies');
    expect(currencies?.permission).toBe(CURRENCY_PERMISSIONS.show);
  });

  it('places Users under the Platform group and gates it by users.show', () => {
    const platform = NAV_ITEMS.find((item) => item.label === 'nav.platform');
    const users = platform?.children?.find((item) => item.route === '/users');

    expect(users?.label).toBe('nav.users');
    expect(users?.permission).toBe(USERS_PERMISSIONS.show);
  });
});
