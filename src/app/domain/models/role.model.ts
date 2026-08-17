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

export interface RoleTranslation {
  id: number;
  role_id: number;
  locale: string;
  name: string;
  description: string | null;
}

export interface AuditActor {
  id: number;
  name: string;
  email: string;
  image_url: string | null;
}

export interface RoleDetail extends Role {
  translations: RoleTranslation[];
  created_by?: AuditActor | null;
  updated_by?: AuditActor | null;
}
