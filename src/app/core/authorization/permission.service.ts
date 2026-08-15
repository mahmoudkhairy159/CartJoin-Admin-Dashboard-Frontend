import { Injectable } from '@angular/core';

import { PermissionKey } from './permission-keys';
import { Role } from '@domain/models/role.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';

export type PermissionInput = PermissionKey | readonly PermissionKey[] | null | undefined;

@Injectable({ providedIn: 'root' })
export class PermissionService {
  has(role: Role | null | undefined, key: PermissionKey): boolean {
    if (!role) {
      return false;
    }

    if (role.permission_type === RolePermissionType.ALL) {
      return true;
    }

    return role.permissions?.includes(key) ?? false;
  }

  hasAny(role: Role | null | undefined, input: PermissionInput): boolean {
    if (input === null || input === undefined) {
      return true;
    }

    const keys = Array.isArray(input) ? input : [input];
    return keys.some((key) => this.has(role, key));
  }
}
