import { PermissionKey } from '@core/authorization/permission-keys';
import { RolePermissionType } from '@domain/enums/role-permission-type';

export interface Role {
  id: number;
  name: string;
  description: string | null;
  permission_type: RolePermissionType;
  permissions: PermissionKey[] | null;
  admins_count?: number;
}
