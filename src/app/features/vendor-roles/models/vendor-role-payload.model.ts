import { VendorAclPermissionKey } from './vendor-permission.model';

export type VendorRolePermissionTypePayload = 'all' | 'custom';

export interface VendorRoleTranslationPayload {
  name: string;
  description?: string | null;
}

interface VendorRolePayloadBase {
  en: VendorRoleTranslationPayload;
  ar: VendorRoleTranslationPayload;
  permission_type: VendorRolePermissionTypePayload;
  permissions?: readonly VendorAclPermissionKey[];
}

export interface VendorRoleCreatePayload extends VendorRolePayloadBase {
  vendor_id: number;
}

/** A role cannot move vendors; vendor_id is absent from the update contract. */
export type VendorRoleUpdatePayload = VendorRolePayloadBase;
