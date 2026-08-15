import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { SidebarComponent } from './sidebar.component';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';

describe('SidebarComponent', () => {
  const items: readonly NavItem[] = [
    {
      label: 'Dashboard',
      icon: 'ri-dashboard-line',
      route: '/dashboard',
      permission: 'dashboard.show',
    },
    {
      label: 'Settings',
      icon: 'ri-settings-line',
      children: [
        {
          label: 'Platform',
          icon: 'ri-tools-line',
          route: '/settings',
          permission: 'settings.platform.manage',
        },
      ],
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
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
    session.setAdmin(admin(['dashboard.show']));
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
