import { FilterSpec, ListQuery, positiveIntegerQueryValue, zeroOrOneQueryValue } from '@shared/utils/list-query';
import { QueryParamValue } from '@core/api/query-params.util';
import { BannerPlacement } from '@domain/enums/banner-placement';

export interface BannerFilters {
  tenantId?: number;
  placement?: BannerPlacement;
  isActive?: 0 | 1;
}

export type BannerListQuery = ListQuery<BannerFilters>;
export const BANNER_FILTER_SPEC: FilterSpec<BannerFilters> = {
  tenantId: positiveIntegerQueryValue,
  placement: (value) => positiveIntegerQueryValue(value) as BannerPlacement | undefined,
  isActive: zeroOrOneQueryValue,
};

export function bannerListParams(query: BannerListQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    page: query.page,
    per_page: query.per_page,
    sortBy: query.sort?.field,
    sortDirection: query.sort?.direction,
    tenantId: query.tenantId,
    placement: query.placement,
    isActive: query.isActive,
  };
}
