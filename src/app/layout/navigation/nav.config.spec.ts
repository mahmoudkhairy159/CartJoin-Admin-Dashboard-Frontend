import { NavItem } from '@core/models/nav-item.model';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { VENDOR_ROLE_PERMISSIONS } from '@features/vendor-roles/vendor-roles.permissions';
import { OPERATIONS_PERMISSIONS } from '@features/marketplace-operations/operations.permissions';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import {
  COLOR_PERMISSIONS,
  CONFIG_PERMISSIONS,
  TAG_PERMISSIONS,
} from '@features/core/core.permissions';
import {
  CITY_PERMISSIONS,
  COUNTRY_PERMISSIONS,
  STATE_PERMISSIONS,
} from '@features/geo/geo.permissions';
import { NOTIFICATION_PERMISSIONS } from '@features/notifications/notifications.permissions';
import { PLATFORM_SETTINGS_PERMISSIONS } from '@features/platform-settings/platform-settings.permissions';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { NAV_ITEMS } from './nav.config';

function walk(items: readonly NavItem[]): readonly NavItem[] {
  return items.flatMap((item) => [item, ...walk(item.children ?? [])]);
}

function find(id: string): NavItem {
  const item = walk(NAV_ITEMS).find((candidate) => candidate.id === id);
  if (!item) {
    throw new Error(`No nav item with id "${id}"`);
  }
  return item;
}

function childIds(id: string): readonly string[] {
  return (find(id).children ?? []).map((child) => child.id);
}

describe('NAV_ITEMS structure', () => {
  it('gives every node a tree-unique id', () => {
    const ids = walk(NAV_ITEMS).map((item) => item.id);

    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reuses one label for both the Commissions group and the Commissions list', () => {
    // The exact collision that forced identity off `label` and onto `id`.
    expect(find('commissions').label).toBe('nav.commissions');
    expect(find('commissions-list').label).toBe('nav.commissions');
    expect(find('commissions').route).toBeUndefined();
    expect(find('commissions-list').route).toBe('/commissions');
  });

  it('makes every node either a routed leaf or a non-empty group', () => {
    for (const item of walk(NAV_ITEMS)) {
      if (item.children?.length) {
        expect(item.route).toBeUndefined();
      } else {
        expect(item.route).toBeTruthy();
      }
    }
  });

  it('never gates a group — only its leaves', () => {
    for (const item of walk(NAV_ITEMS)) {
      if (item.children?.length) {
        expect(item.permission).toBeUndefined();
      }
    }
  });

  it('declares the six sub-title sections, in order, on top-level items only', () => {
    const sections = [...new Set(NAV_ITEMS.map((item) => item.section))];

    expect(sections).toEqual([
      'nav.sections.overview',
      'nav.sections.commerce',
      'nav.sections.finance',
      'nav.sections.people',
      'nav.sections.content',
      'nav.sections.system',
    ]);
    for (const item of walk(NAV_ITEMS).filter((node) => !NAV_ITEMS.includes(node))) {
      expect(item.section).toBeUndefined();
    }
  });
});

describe('NAV_ITEMS information architecture', () => {
  it('keeps Tenants, Branches and Tenant Admins together under Tenancy', () => {
    expect((find('tenancy').children ?? []).map((item) => item.route)).toEqual([
      '/tenants',
      '/tenant-branches',
      '/tenant-admins',
    ]);
    expect(find('tenant-admins').permission).toBe(TENANT_ADMIN_PERMISSIONS.show);
  });

  it('exposes neither a Tenant Administration group nor Tenant Roles', () => {
    const allItems = walk(NAV_ITEMS);

    expect(allItems.some((item) => item.label === 'nav.tenantAdministration')).toBe(false);
    expect(allItems.some((item) => item.route === '/tenant-roles')).toBe(false);
  });

  it('links Vendor Roles from Marketplace behind its own generated key', () => {
    expect(childIds('marketplace')).toEqual([
      'discovery',
      'marketplace-operations',
      'vendors',
      'vendor-admins',
      'vendor-roles',
      'tenant-vendors',
    ]);
    expect(find('vendor-roles').route).toBe('/vendor-roles');
    expect(find('vendor-roles').permission).toBe(VENDOR_ROLE_PERMISSIONS.show);
    expect(find('marketplace-operations').route).toBe('/marketplace-operations');
    expect(find('marketplace-operations').permission).toBe(OPERATIONS_PERMISSIONS.show);
    expect(find('discovery').route).toBe('/discovery');
    expect(find('discovery').permission).toBe('discovery.review');
  });

  it('splits the order chain into Fulfilment and Billing at depth 3', () => {
    expect(childIds('orders')).toEqual(['orders-list', 'fulfilment', 'billing']);
    expect((find('fulfilment').children ?? []).map((item) => item.route)).toEqual([
      '/shipments',
      '/returns',
    ]);
    expect((find('billing').children ?? []).map((item) => item.route)).toEqual([
      '/invoices',
      '/payments',
      '/refunds',
      '/invoice-sequences',
    ]);
    expect(find('invoice-sequences').permission).toBe(INVOICE_PERMISSIONS.sequenceIntegrity);
  });

  it('groups each finance ledger under its own sub-group', () => {
    expect(childIds('finance')).toEqual([
      'commissions',
      'settlements',
      'wallet',
      'gift-cards',
      'loyalty',
    ]);
    expect((find('commissions').children ?? []).map((item) => item.route)).toEqual([
      '/commissions',
      '/commission-adjustments',
      '/commissions/reports',
    ]);
    expect(find('commission-reports').permission).toBe(COMMISSION_PERMISSIONS.report);
  });

  it('moves the configuration registries out of their transactional groups', () => {
    expect(childIds('configurations')).toEqual([
      'settings-overview',
      'platform-settings',
      'storefront-settings',
      'configs',
      'feature-releases',
      'feature-flags',
      'taxes',
      'currencies',
      'shipping-providers',
      'reference-data',
    ]);
    expect(find('platform-settings').permission).toBe(PLATFORM_SETTINGS_PERMISSIONS.show);
    expect(find('configs').permission).toBe(CONFIG_PERMISSIONS.show);
    expect(find('taxes').permission).toBe(TAX_PERMISSIONS.show);
  });

  it('nests the lookup registries one level deeper under Reference data', () => {
    expect((find('reference-data').children ?? []).map((item) => item.route)).toEqual([
      '/tags',
      '/colors',
      '/geo/countries',
      '/geo/states',
      '/geo/cities',
    ]);
    expect(find('tags').permission).toBe(TAG_PERMISSIONS.show);
    expect(find('colors').permission).toBe(COLOR_PERMISSIONS.show);
    expect(find('geo-countries').permission).toBe(COUNTRY_PERMISSIONS.show);
    expect(find('geo-states').permission).toBe(STATE_PERMISSIONS.show);
    expect(find('geo-cities').permission).toBe(CITY_PERMISSIONS.show);
  });

  it('puts Users, User groups and Reviews under Customers instead of Platform and Finance', () => {
    expect(childIds('customers')).toEqual(['users', 'user-groups', 'reviews']);
    expect(find('users').permission).toBe(USERS_PERMISSIONS.show);
    expect(walk(NAV_ITEMS).some((item) => item.label === 'nav.platform')).toBe(false);
  });

  it('adds the three previously unlinked destinations', () => {
    const routes = walk(NAV_ITEMS).map((item) => item.route);

    expect(routes).toContain('/categories/tree');
    expect(routes).toContain('/notifications/broadcast');
    expect(routes).toContain('/notifications/inbox');
    expect(find('category-tree').permission).toBe(CATEGORY_PERMISSIONS.show);
    expect(find('notifications-broadcast').permission).toEqual([
      NOTIFICATION_PERMISSIONS.send,
      'notification-campaigns.manage',
    ]);
  });

  it('leaves the operator inbox ungated, because the endpoint is auth-only', () => {
    expect(find('notifications-inbox').permission).toBeUndefined();
  });

  it('marks exact only the list routes a sibling screen would swallow', () => {
    const exactRoutes = walk(NAV_ITEMS)
      .filter((item) => item.exact === true)
      .map((item) => item.route);

    expect(exactRoutes).toEqual(['/categories', '/commissions', '/notifications', '/webhooks']);
  });
});
