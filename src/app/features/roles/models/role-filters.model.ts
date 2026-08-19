import { ListQuerySort } from '@shared/utils/list-query';

export interface RoleListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  sort?: ListQuerySort;
}
