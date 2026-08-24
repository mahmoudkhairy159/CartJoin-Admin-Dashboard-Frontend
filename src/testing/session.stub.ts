import { TestBed } from '@angular/core/testing';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { Role } from '@domain/models/role.model';

/**
 * A signed-in platform admin holding exactly `permissions` — the setup every
 * permission-gating spec needs, so each feature stops re-declaring the same
 * `Administrator` fixture.
 */
export function signInWith(permissions: readonly PermissionKey[]): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setAdmin(adminWithPermissions(permissions));
  return session;
}

export function adminWithPermissions(permissions: readonly PermissionKey[]): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin_1',
    phone: '+201234567890',
    birth_date: null,
    name: 'Admin 1',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    role: roleWith(permissions),
  };
}

export function roleWith(permissions: readonly PermissionKey[]): Role {
  return {
    id: 99,
    name: 'Operator',
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: [...permissions],
    admins_count: 1,
  };
}
