import { TENANT_ADMIN_FILTER_SPEC } from '@features/tenant-admins/models/tenant-admin-filters.model';
import { TENANT_BRANCH_FILTER_SPEC } from '@features/tenant-branches/models/tenant-branch-filters.model';
import { TENANT_ROLE_FILTER_SPEC } from '@features/tenant-roles/models/tenant-role-filters.model';

import { createListQueryResetPatch } from './list-query-reset';

describe('TenantDetail list query reset', () => {
  it('resets generic list params and the union of all embedded feature filter specs', () => {
    expect(
      createListQueryResetPatch(
        TENANT_BRANCH_FILTER_SPEC,
        TENANT_ADMIN_FILTER_SPEC,
        TENANT_ROLE_FILTER_SPEC,
      ),
    ).toEqual({
      page: null,
      per_page: null,
      search: null,
      sortBy: null,
      sortDirection: null,
      tenantId: null,
      roleId: null,
      isActive: null,
      blocked: null,
      deletedByUser: null,
    });
  });
});
