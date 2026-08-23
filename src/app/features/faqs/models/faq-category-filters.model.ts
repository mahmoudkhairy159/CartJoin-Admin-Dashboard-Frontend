import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

export interface FaqCategoryFilters {
  tenantId: number;
  isActive: 0 | 1;
}

export const FAQ_CATEGORY_FILTER_SPEC: FilterSpec<FaqCategoryFilters> = {
  tenantId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type FaqCategoryListQuery = ListQuery<FaqCategoryFilters>;

export interface FaqCategoryDropdownQuery {
  search?: string;
  per_page?: number;
  tenantId?: number;
  isActive?: 0 | 1;
}

/** Mirrors `FaqCategoryController::indexSortableColumns()`. */
export const FAQ_CATEGORY_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'sort_order',
  'is_active',
  'faqs_count',
  'name',
] as const;
