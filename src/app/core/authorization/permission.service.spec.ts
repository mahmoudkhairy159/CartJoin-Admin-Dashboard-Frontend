import { TestBed } from '@angular/core/testing';

import { PermissionService } from './permission.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Role } from '@domain/models/role.model';

describe('PermissionService', () => {
  let service: PermissionService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PermissionService);
  });

  it('grants every key for permission type all', () => {
    expect(service.has(role(RolePermissionType.ALL, []), 'settings.platform.manage')).toBe(true);
  });

  it('respects the explicit list for custom roles', () => {
    const custom = role(RolePermissionType.CUSTOM, ['dashboard.show']);

    expect(service.has(custom, 'dashboard.show')).toBe(true);
    expect(service.has(custom, 'settings.platform.manage')).toBe(false);
  });

  it('grants nothing for a missing role and treats multi-segment keys as opaque', () => {
    expect(service.has(null, 'dashboard.show')).toBe(false);
    expect(
      service.has(
        role(RolePermissionType.CUSTOM, ['catalog.products.publish']),
        'catalog.products.show',
      ),
    ).toBe(false);
  });
});

function role(permissionType: RolePermissionType, permissions: Role['permissions']): Role {
  return {
    id: 1,
    name: 'Role',
    description: null,
    permission_type: permissionType,
    permissions,
  };
}
