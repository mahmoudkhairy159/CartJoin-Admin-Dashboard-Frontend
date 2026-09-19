import { describe, expect, it } from 'vitest';

import { RolePermissionType } from '@domain/enums/role-permission-type';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { permissionTypeVariant } from './permission-type-variant';

describe('permissionTypeVariant', () => {
  it('never lets ALL inherit the chip\'s "1 = success" derivation', () => {
    // The defect this helper exists for: with no explicit variant the chip
    // reads value `1` as green, painting the role that holds *every*
    // permission as healthy.
    expect(permissionTypeVariant(RolePermissionType.ALL)).toBe('info');
  });

  it('keeps CUSTOM on the plain informational tone', () => {
    expect(permissionTypeVariant(RolePermissionType.CUSTOM)).toBe('neutral');
  });

  it('is shared because the three generated enums are value-identical', () => {
    expect(TenantRolePermissionType.ALL).toBe(RolePermissionType.ALL);
    expect(VendorRolePermissionType.ALL).toBe(RolePermissionType.ALL);
    expect(permissionTypeVariant(TenantRolePermissionType.ALL)).toBe('info');
    expect(permissionTypeVariant(VendorRolePermissionType.ALL)).toBe('info');
    expect(permissionTypeVariant(TenantRolePermissionType.CUSTOM)).toBe('neutral');
    expect(permissionTypeVariant(VendorRolePermissionType.CUSTOM)).toBe('neutral');
  });

  it('degrades a missing or unrecognised value to neutral, never to a polarity', () => {
    expect(permissionTypeVariant(null)).toBe('neutral');
    expect(permissionTypeVariant(undefined)).toBe('neutral');
    expect(permissionTypeVariant(99)).toBe('neutral');
  });
});
