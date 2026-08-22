import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantPermissionKey } from '@features/tenant-roles/models/tenant-permission.model';

/** One role row. TenantRole resources expose neither tenant_id nor tenant (C-007). */
export interface TenantRoleListItem {
  id: number;
  name: string;
  description: string | null;
  permission_type: TenantRolePermissionType;
  admins_count?: number;
}

export interface TenantRoleTranslation {
  locale: 'en' | 'ar';
  name: string;
  description: string | null;
}

/** Detail response. The owning tenant remains deliberately unknowable (C-007). */
export interface TenantRole extends TenantRoleListItem {
  permissions: TenantPermissionKey[] | null;
  admins_count: number;
  created_at: string;
  updated_at: string;
  translations: TenantRoleTranslation[];
}
