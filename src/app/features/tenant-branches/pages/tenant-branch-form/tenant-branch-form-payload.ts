import {
  TenantBranchCreatePayload,
  TenantBranchUpdatePayload,
} from '../../models/tenant-branch-payload.model';

/** Shape of `branchForm.getRawValue()` — the source every payload is built from. */
export interface TenantBranchFormValue {
  en: { name: string };
  ar: { name: string };
  tenant_id: number | null;
  address: {
    address: string;
    latitude: number | null;
    longitude: number | null;
  };
  phone: string;
  email: string;
}

export function toTenantBranchCreatePayload(value: TenantBranchFormValue): TenantBranchCreatePayload {
  return {
    tenant_id: requiredTenantId(value.tenant_id),
    en: { name: value.en.name },
    ar: { name: value.ar.name },
    address: {
      address: value.address.address,
      latitude: requiredCoordinate(value.address.latitude, 'latitude'),
      longitude: requiredCoordinate(value.address.longitude, 'longitude'),
    },
    phone: normalizeOptionalText(value.phone),
    email: normalizeOptionalText(value.email),
  };
}

/** Coerce HTML number-input strings before bounds checks reach the wire. */
function asNumber(value: number | null | string): number | null {
  if (value === null || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * `tenant_id` has no rule in `UpdateTenantBranchRequest` and no path to change
 * after creation, so it is stripped here — a stale form model can never
 * submit it (FR-022). The service strips it again at its own boundary.
 */
export function toTenantBranchUpdatePayload(value: TenantBranchFormValue): TenantBranchUpdatePayload {
  return {
    en: { name: value.en.name },
    ar: { name: value.ar.name },
    address: {
      address: value.address.address,
      latitude: requiredCoordinate(value.address.latitude, 'latitude'),
      longitude: requiredCoordinate(value.address.longitude, 'longitude'),
    },
    phone: normalizeOptionalText(value.phone),
    email: normalizeOptionalText(value.email),
  };
}

function requiredTenantId(tenantId: number | null): number {
  if (tenantId === null) {
    throw new Error('Owning tenant must be selected before the payload is built.');
  }
  return tenantId;
}

function requiredCoordinate(value: number | null | string, label: string): number {
  const parsed = asNumber(value);
  if (parsed === null) {
    throw new Error(`Branch ${label} must be set before the payload is built.`);
  }
  return parsed;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
