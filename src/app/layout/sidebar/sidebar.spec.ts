import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { NavItem } from '@core/models/nav-item.model';
import { SidebarComponent } from './sidebar.component';
import { SidebarCollapseService } from './sidebar-collapse.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { PAYOUT_PERMISSIONS } from '@features/settlements/settlements.permissions';
import { SEO_PERMISSIONS } from '@features/seo/seo.permissions';
import { CITY_PERMISSIONS } from '@features/geo/geo.permissions';
import { SHIPMENT_PERMISSIONS } from '@features/shipments/shipments.permissions';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';

@Component({
  standalone: true,
  template: '',
})
class SidebarRouteStubComponent {}

const DASHBOARD_SHOW_PERMISSION = 'dashboard.show' satisfies PermissionKey;
const SETTINGS_PLATFORM_MANAGE_PERMISSION = 'settings.platform.manage' satisfies PermissionKey;
const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;

describe('SidebarComponent', () => {
  const items: readonly NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: 'ri-dashboard-line',
      route: '/dashboard',
      permission: DASHBOARD_SHOW_PERMISSION,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: 'ri-settings-line',
      children: [
        {
          id: 'settings-platform',
          label: 'Platform',
          icon: 'ri-tools-line',
          route: '/settings',
          permission: SETTINGS_PLATFORM_MANAGE_PERMISSION,
        },
        {
          id: 'settings-other',
          label: 'Other',
          icon: 'ri-tools-line',
          route: '/settings/other',
          permission: SETTINGS_PLATFORM_MANAGE_PERMISSION,
        },
      ],
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([
          { path: 'dashboard', component: SidebarRouteStubComponent },
          { path: 'roles', component: SidebarRouteStubComponent },
          { path: 'admins', component: SidebarRouteStubComponent },
          { path: 'admins/:id', component: SidebarRouteStubComponent },
          { path: 'admins-archive', component: SidebarRouteStubComponent },
          { path: 'reports/:type', component: SidebarRouteStubComponent },
          { path: 'categories', component: SidebarRouteStubComponent },
          { path: 'categories/:id', component: SidebarRouteStubComponent },
          { path: 'shipments', component: SidebarRouteStubComponent },
        ]),
        {
          provide: TranslateService,
          useValue: {
            translate: (key: string) => () => key,
            instant: (key: string) => key,
            onTranslationRefresh: of(undefined),
          },
        },
      ],
    }).compileComponents();
  });

  function render(
    permissions: Administrator['role']['permissions'],
    type: RolePermissionType = RolePermissionType.CUSTOM,
    navItems: readonly NavItem[] = NAV_ITEMS,
  ): ComponentFixture<SidebarComponent> {
    TestBed.inject(SessionStore).setAdmin(admin(permissions, type));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', navItems);
    fixture.detectChanges();
    return fixture;
  }

  // ── permission filtering ────────────────────────────────────────────────

  it('filters items by role and hides empty groups', () => {
    const fixture = render([DASHBOARD_SHOW_PERMISSION], RolePermissionType.CUSTOM, items);

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Dashboard');
    expect(text).not.toContain('Settings');
    expect(text).not.toContain('Platform');
  });

  it('shows every item for a role granting all permissions', () => {
    const fixture = render(null, RolePermissionType.ALL, items);

    expect(fixture.nativeElement.textContent).toContain('Platform');
  });

  it('hides the Administration group when neither child is permitted', () => {
    const content = render([DASHBOARD_SHOW_PERMISSION]).nativeElement.textContent as string;

    expect(content).not.toContain('nav.administration');
    expect(content).not.toContain('nav.roles');
    expect(content).not.toContain('nav.admins');
  });

  it('shows both Administration children for a role granting all permissions', () => {
    const content = render(null, RolePermissionType.ALL).nativeElement.textContent as string;

    expect(content).toContain('nav.administration');
    expect(content).toContain('nav.roles');
    expect(content).toContain('nav.admins');
  });

  it('filters a depth-3 leaf independently of its siblings', () => {
    const content = render([SHIPMENT_PERMISSIONS.show, RETURN_PERMISSIONS.show]).nativeElement
      .textContent as string;

    expect(content).toContain('nav.shipments');
    expect(content).toContain('nav.returns');
    expect(content).not.toContain('nav.invoices');
    expect(content).not.toContain('nav.allOrders');
  });

  // ── three-level rendering ───────────────────────────────────────────────

  it('renders three levels of Tagus nav markup for an all-permissions role', () => {
    const fixture = render(null, RolePermissionType.ALL);

    const thirdLevelLink = fixture.nativeElement.querySelector(
      '.sidebar-sub-menu .sidemenu-item .sidebar-sub-menu .sidemenu-item .sidemenu-link',
    ) as HTMLAnchorElement | null;

    expect(thirdLevelLink).not.toBeNull();
    const thirdLevelRoutes = [
      ...fixture.nativeElement.querySelectorAll(
        '.sidebar-sub-menu .sidemenu-item .sidebar-sub-menu .sidemenu-item .sidemenu-link',
      ),
    ].map((link) => (link as HTMLAnchorElement).getAttribute('href'));

    expect(thirdLevelRoutes).toContain('/shipments');
    expect(thirdLevelRoutes).toContain('/geo/cities');
  });

  it('renders the six section headings', () => {
    const fixture = render(null, RolePermissionType.ALL);

    const headings = [...fixture.nativeElement.querySelectorAll('.sub-title')].map((node) =>
      (node as HTMLElement).textContent?.trim(),
    );

    expect(headings).toEqual([
      'nav.sections.overview',
      'nav.sections.commerce',
      'nav.sections.finance',
      'nav.sections.people',
      'nav.sections.content',
      'nav.sections.system',
    ]);
  });

  // ── single-child collapse ───────────────────────────────────────────────

  it('hoists a commission.report-only role straight to the report link', () => {
    const fixture = render([COMMISSION_PERMISSIONS.report]);
    const content = fixture.nativeElement.textContent as string;

    expect(content).toContain('nav.commissionReports');
    expect(content).not.toContain('nav.finance');
    expect(content).not.toContain('nav.commissionAdjustments');

    const topLevel = fixture.nativeElement.querySelector(
      'a.sidebar-menu-link[href="/commissions/reports"]',
    );
    expect(topLevel).not.toBeNull();
    expect(fixture.nativeElement.querySelector('mat-expansion-panel')).toBeNull();
  });

  it('hoists a payouts.reconcile-only role straight to the payouts link', () => {
    const fixture = render([PAYOUT_PERMISSIONS.reconcile]);

    expect(
      fixture.nativeElement.querySelector('a.sidebar-menu-link[href="/payouts"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('nav.settlementsGroup');
  });

  it('hoists a seo.meta.show-only role straight to the SEO meta link', () => {
    const fixture = render([SEO_PERMISSIONS.metaShow]);

    expect(
      fixture.nativeElement.querySelector('a.sidebar-menu-link[href="/seo/meta"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('nav.seoRedirects');
  });

  it('hoists a cities.show-only role out of four levels of wrapper', () => {
    const fixture = render([CITY_PERMISSIONS.show]);
    const content = fixture.nativeElement.textContent as string;

    expect(
      fixture.nativeElement.querySelector('a.sidebar-menu-link[href="/geo/cities"]'),
    ).not.toBeNull();
    expect(content).not.toContain('nav.configurations');
    expect(content).not.toContain('nav.referenceData');
  });

  it('keeps the group when two children survive', () => {
    const fixture = render([SEO_PERMISSIONS.metaShow, SEO_PERMISSIONS.redirectsShow]);
    const content = fixture.nativeElement.textContent as string;

    expect(content).toContain('nav.seo');
    expect(content).toContain('nav.seoMeta');
    expect(content).toContain('nav.seoRedirects');
  });

  // ── active state and expansion ──────────────────────────────────────────

  it.each([
    { url: '/reports/customer-cohorts', current: ['/reports/customer-cohorts'], groups: 0 },
    { url: '/reports/revenue', current: ['/reports'], groups: 0 },
    { url: '/categories?page=2#filters', current: ['/categories'], groups: 1 },
    { url: '/categories;view=compact', current: ['/categories'], groups: 1 },
    { url: '/categories/tree', current: ['/categories/tree'], groups: 1 },
    { url: '/categories/42', current: [], groups: 0 },
    { url: '/admins/42', current: ['/admins'], groups: 1 },
    { url: '/admins-archive', current: [], groups: 0 },
  ])(
    'matches the most specific permitted link and its parents on $url',
    async ({ url, current, groups }) => {
      const fixture = render(null, RolePermissionType.ALL);
      await TestBed.inject(Router).navigateByUrl(url);
      fixture.detectChanges();

      const host: HTMLElement = fixture.nativeElement;
      const links = (selector: string) =>
        Array.from(host.querySelectorAll(selector), (link) => link.getAttribute('href'));
      expect(links('a[aria-current="page"]')).toEqual(current);
      expect(links('a.active')).toEqual(current);
      expect(host.querySelectorAll('.is-active-trail[aria-expanded="true"]')).toHaveLength(groups);
    },
  );

  it('falls back to the visible parent route if the more specific link is unavailable', async () => {
    const fixture = render([ADMINS_SHOW_PERMISSION], RolePermissionType.CUSTOM, [
      {
        id: 'admins',
        label: 'Admins',
        icon: '',
        route: '/admins',
        permission: ADMINS_SHOW_PERMISSION,
      },
      {
        id: 'other',
        label: 'Other',
        icon: '',
        route: '/admins/42',
        permission: DASHBOARD_SHOW_PERMISSION,
      },
    ]);
    await TestBed.inject(Router).navigateByUrl('/admins/42');
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('a[href="/admins/42"]')).toBeNull();
    expect(host.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/admins');
  });

  it('opens the active groups when the session arrives after a deep link', async () => {
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/shipments');
    TestBed.inject(SessionStore).setAdmin(admin(null, RolePermissionType.ALL));
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('.is-active-trail[aria-expanded="true"]')).toHaveLength(2);
    expect(host.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/shipments');
  });

  it('marks the active nav item as current', async () => {
    const fixture = render([ADMINS_SHOW_PERMISSION]);

    await TestBed.inject(Router).navigateByUrl('/admins');
    fixture.detectChanges();

    const current = fixture.nativeElement.querySelector(
      'a[aria-current="page"]',
    ) as HTMLAnchorElement | null;
    expect(current?.textContent).toContain('nav.admins');
  });

  it('keeps the list entry highlighted on a detail route', async () => {
    const fixture = render([ADMINS_SHOW_PERMISSION]);

    await TestBed.inject(Router).navigateByUrl('/admins/42');
    fixture.detectChanges();

    const current = fixture.nativeElement.querySelector(
      'a[aria-current="page"]',
    ) as HTMLAnchorElement | null;
    expect(current?.textContent).toContain('nav.admins');
  });

  it('opens the whole ancestor chain of an active grandchild route', async () => {
    const fixture = render(null, RolePermissionType.ALL);
    const component = fixture.componentInstance;

    await TestBed.inject(Router).navigateByUrl('/shipments');
    fixture.detectChanges();

    expect(component.isOpen({ id: 'orders' } as NavItem)).toBe(true);
    expect(component.isOpen({ id: 'fulfilment' } as NavItem)).toBe(true);
  });

  it('keeps a hand-opened panel open across a navigation', async () => {
    const fixture = render(null, RolePermissionType.ALL);
    const component = fixture.componentInstance;

    component.setOpen({ id: 'administration' } as NavItem, true);
    await TestBed.inject(Router).navigateByUrl('/shipments');
    fixture.detectChanges();

    expect(component.isOpen({ id: 'administration' } as NavItem)).toBe(true);
    expect(component.isOpen({ id: 'orders' } as NavItem)).toBe(true);
  });

  // ── mobile drawer ───────────────────────────────────────────────────────

  it('keeps a collapsed desktop rail separate from an open drawer across resizes', () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    const original = window.matchMedia;
    window.matchMedia = () => media as MediaQueryList;
    const resize = (matches: boolean): void => {
      media.matches = matches;
      media.dispatchEvent(Object.assign(new Event('change'), { matches }));
    };
    try {
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      resize(true);
      expect(collapse.drawerOpen()).toBe(false);
      collapse.toggle();
      expect(collapse.drawerOpen()).toBe(true);
      resize(false);
      expect(collapse.drawerOpen()).toBe(false);
      expect(collapse.collapsed()).toBe(true);
      resize(true);
      expect(collapse.drawerOpen()).toBe(false);
    } finally {
      window.matchMedia = original;
    }
  });

  it.each([375, 960])('closes the drawer after a navigation at %ipx', async (width) => {
    const original = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });

    try {
      const fixture = render([ADMINS_SHOW_PERMISSION]);
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      expect(collapse.collapsed()).toBe(true);

      await TestBed.inject(Router).navigateByUrl('/admins');
      fixture.detectChanges();

      expect(collapse.collapsed()).toBe(false);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: original, configurable: true });
    }
  });

  it('leaves the desktop rail collapsed after a navigation', async () => {
    const original = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });

    try {
      const fixture = render([ADMINS_SHOW_PERMISSION]);
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();

      await TestBed.inject(Router).navigateByUrl('/admins');
      fixture.detectChanges();

      expect(collapse.collapsed()).toBe(true);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: original, configurable: true });
    }
  });

  it('renders an inert off-canvas sidebar and a scrim that closes the drawer', () => {
    const original = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 960, configurable: true });

    try {
      const fixture = render([ADMINS_SHOW_PERMISSION]);
      const collapse = TestBed.inject(SidebarCollapseService);
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(true);
      collapse.toggle();
      fixture.detectChanges();

      const scrim = fixture.nativeElement.querySelector('.sidebar-scrim') as HTMLElement;
      expect(scrim.classList).toContain('visible');
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(false);

      scrim.click();
      fixture.detectChanges();

      expect(collapse.collapsed()).toBe(false);
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(true);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: original, configurable: true });
    }
  });
});

function admin(
  permissions: Administrator['role']['permissions'],
  type: RolePermissionType = RolePermissionType.CUSTOM,
): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin01',
    phone: '+201001001001',
    birth_date: null,
    name: 'Admin User',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-15',
    updated_at: '2026-08-15',
    role: { id: 1, name: 'Role', description: null, permission_type: type, permissions },
  };
}
