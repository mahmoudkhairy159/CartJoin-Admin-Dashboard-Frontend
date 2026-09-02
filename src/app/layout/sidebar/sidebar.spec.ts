import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { NavItem } from '@core/models/nav-item.model';
import { SidebarComponent } from './sidebar.component';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { COUPON_PERMISSIONS } from '@features/coupons/coupons.permissions';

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
      label: 'Dashboard',
      icon: 'ri-dashboard-line',
      route: '/dashboard',
      permission: DASHBOARD_SHOW_PERMISSION,
    },
    {
      label: 'Settings',
      icon: 'ri-settings-line',
      children: [
        {
          label: 'Platform',
          icon: 'ri-tools-line',
          route: '/settings',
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

  it('filters items by role and hides empty groups', () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin([DASHBOARD_SHOW_PERMISSION]));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Dashboard');
    expect(text).not.toContain('Settings');
    expect(text).not.toContain('Platform');
  });

  it('shows every item for a role granting all permissions', () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin(null, RolePermissionType.ALL));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Platform');
  });

  it('hides the Administration group when neither child is permitted', () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin([DASHBOARD_SHOW_PERMISSION]));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', NAV_ITEMS);
    fixture.detectChanges();

    const content = fixture.nativeElement.textContent as string;
    expect(content).not.toContain('nav.administration');
    expect(content).not.toContain('nav.roles');
    expect(content).not.toContain('nav.admins');
  });

  it('shows only the Admins child for an admins.show-only actor', () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin([ADMINS_SHOW_PERMISSION]));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', NAV_ITEMS);
    fixture.detectChanges();

    const content = fixture.nativeElement.textContent as string;
    expect(content).toContain('nav.administration');
    expect(content).toContain('nav.admins');
    expect(content).not.toContain('nav.roles');
  });

  it('shows both Administration children for a role granting all permissions', () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin(null, RolePermissionType.ALL));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', NAV_ITEMS);
    fixture.detectChanges();

    const content = fixture.nativeElement.textContent as string;
    expect(content).toContain('nav.administration');
    expect(content).toContain('nav.roles');
    expect(content).toContain('nav.admins');
  });

  it('shows Coupons in Catalog only for coupons.show', () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin([COUPON_PERMISSIONS.show]));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', NAV_ITEMS);
    fixture.detectChanges();

    const content = fixture.nativeElement.textContent as string;
    expect(content).toContain('nav.catalog');
    expect(content).toContain('nav.coupons');
    expect(content).not.toContain('nav.products');
    expect(content).not.toContain('nav.banners');
  });

  it('orders Coupons after Products and before Banners in Catalog', () => {
    const catalog = NAV_ITEMS.find((item) => item.label === 'nav.catalog');
    const labels = catalog?.children?.map((item) => item.label) ?? [];

    expect(labels.indexOf('nav.coupons')).toBe(labels.indexOf('nav.products') + 1);
    expect(labels.indexOf('nav.banners')).toBe(labels.indexOf('nav.coupons') + 1);
  });

  it('marks the active nav item as current', async () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin([ADMINS_SHOW_PERMISSION]));
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', NAV_ITEMS);
    fixture.detectChanges();

    await TestBed.inject(Router).navigateByUrl('/admins');
    fixture.detectChanges();

    const current = fixture.nativeElement.querySelector(
      'a[aria-current="page"]',
    ) as HTMLAnchorElement | null;
    expect(current?.textContent).toContain('nav.admins');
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
