/**
 * Vendor-staff permissions are a runtime catalogue returned by
 * `/vendor-permissions`. They are not platform `PermissionKey` values.
 */
export type VendorAclPermissionKey = string;

export interface VendorPermissionEntry {
  key: VendorAclPermissionKey;
  name?: string;
  label?: string;
}

export interface VendorPermissionGroup {
  name: string;
  sort: number;
  permissions: VendorPermissionEntry[];
}

export type VendorPermissionCatalogue = Record<string, VendorPermissionGroup>;
