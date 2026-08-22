import { TenantPermissionKey } from './tenant-permission.model';

export interface TenantRoleTranslationPayload {
  name: string;
  description?: string | null;
}

interface TenantRolePayloadBase {
  en: TenantRoleTranslationPayload;
  ar: TenantRoleTranslationPayload;
  permission_type: 'all' | 'custom';
  permissions?: TenantPermissionKey[];
}

export interface TenantRoleCreatePayload extends TenantRolePayloadBase {
  tenant_id: number;
}

/** A role cannot move tenants; tenant_id is absent from the update contract. */
export type TenantRoleUpdatePayload = TenantRolePayloadBase;
