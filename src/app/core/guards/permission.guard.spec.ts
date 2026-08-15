import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlTree } from '@angular/router';

import { permissionGuard } from './permission.guard';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';

describe('permissionGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('allows granted permissions and redirects denied permissions', () => {
    const session = TestBed.inject(SessionStore);
    session.setAdmin(admin(['dashboard.show']));

    expect(
      TestBed.runInInjectionContext(() =>
        permissionGuard({ data: { permission: 'dashboard.show' } }, [], {} as never),
      ),
    ).toBe(true);
    expect(
      TestBed.runInInjectionContext(() =>
        permissionGuard({ data: { permission: 'settings.platform.manage' } }, [], {} as never),
      ) instanceof UrlTree,
    ).toBe(true);
  });
});

function admin(permissions: Administrator['role']['permissions']): Administrator {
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
    role: {
      id: 1,
      name: 'Custom',
      description: null,
      permission_type: RolePermissionType.CUSTOM,
      permissions,
    },
  };
}
