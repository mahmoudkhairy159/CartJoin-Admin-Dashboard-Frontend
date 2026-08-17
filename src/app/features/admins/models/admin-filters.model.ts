export interface AdminListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  isActive?: 0 | 1;
  roleId?: number;
  blocked?: 0 | 1;
}
