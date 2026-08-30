import {
  FilterSpec,
  ListQuery,
  stringQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

export interface Tag {
  id: number;
  name: string;
  is_active: 0 | 1;
  created_at: string;
  updated_at: string;
}

export interface TagPayload {
  name: string;
  is_active: 0 | 1;
}

export interface TagFilters {
  isActive: 0 | 1;
}

export type TagListQuery = ListQuery<TagFilters>;

export interface TagDropdownQuery {
  search?: string;
  isActive?: 0 | 1;
  per_page?: number;
}

export const TAG_FILTER_SPEC: FilterSpec<TagFilters> = {
  isActive: zeroOrOneQueryValue,
};

export function tagSearchValue(value: unknown): string | undefined {
  return stringQueryValue(value);
}
