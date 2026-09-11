import { TenantTypeEnum, isTenantTypeEnum } from '@domain/enums/tenant-type-enum';
import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/** The tenants index filters, verified against Modules/Tenant routes/admin-api.php. */
export interface TenantFilters {
  type: TenantTypeEnum;
  isActive: 0 | 1;
  /** `TenantFilter::vendorId()` — tenants a vendor trades on (vendor detail → Tenants tab). */
  vendorId: number;
}

/**
 * The single declaration of the tenants list filters: it drives URL parsing,
 * the filter bar's value round-trip, the clear action, and the list request.
 * There is no `tenantId` filter — the tenant *is* the scope.
 */
export const TENANT_FILTER_SPEC: FilterSpec<TenantFilters> = {
  type: tenantTypeQueryValue,
  isActive: zeroOrOneQueryValue,
  vendorId: positiveIntegerQueryValue,
};

export type TenantListQuery = ListQuery<TenantFilters>;

function tenantTypeQueryValue(value: unknown): TenantTypeEnum | undefined {
  const parsed = positiveIntegerQueryValue(value);
  return parsed !== undefined && isTenantTypeEnum(parsed) ? parsed : undefined;
}
