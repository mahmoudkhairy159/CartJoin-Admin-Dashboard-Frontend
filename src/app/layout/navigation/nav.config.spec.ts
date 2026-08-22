import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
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
});
