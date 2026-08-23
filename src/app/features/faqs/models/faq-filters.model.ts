import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

export interface FaqFilters {
  tenantId: number;
  faqCategoryId: number;
  isActive: 0 | 1;
}

export const FAQ_FILTER_SPEC: FilterSpec<FaqFilters> = {
  tenantId: positiveIntegerQueryValue,
  faqCategoryId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type FaqListQuery = ListQuery<FaqFilters>;

export interface FaqDropdownQuery {
  search?: string;
  per_page?: number;
  tenantId?: number;
  isActive?: 0 | 1;
}

/** Mirrors `FaqController::indexSortableColumns()`. */
export const FAQ_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'sort_order',
  'is_active',
  'question',
] as const;
