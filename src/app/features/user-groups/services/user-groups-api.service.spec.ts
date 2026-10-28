import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { UserGroup } from '@domain/models/user-group.model';
import { apiUrl } from '../../../../testing/api-url';
import { USER_GROUP_SORTABLE_COLUMNS } from '../models/user-group-filters.model';
import { UserGroupsApiService } from './user-groups-api.service';

describe('UserGroupsApiService', () => {
  let service: UserGroupsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(UserGroupsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** `BaseController::handleIndex` reads `(int) $request->get('per_page', 10)`. */
  it('lists on /user-groups defaulting to page 1 and the server default per_page of 10', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/user-groups?page=1&per_page=10'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the filters Admin\\UserGroupController whitelists', () => {
    let result: Paginated<UserGroup> | undefined;

    service
      .listRecords({ page: 3, per_page: 50, search: 'VIP', tenantId: 4, isDefault: 0 })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/user-groups'));
    const params = request.request.params;
    expect(params.get('page')).toBe('3');
    expect(params.get('per_page')).toBe('50');
    expect(params.get('search')).toBe('VIP');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('isDefault')).toBe('0');

    // `UserGroupFilter` implements nothing else, and `only()` drops the rest.
    ['isActive', 'currencyId', 'userGroupId', 'status', 'sortBy'].forEach((key) => {
      expect(params.has(key)).toBe(false);
    });

    request.flush(pageEnvelope([userGroupRow()]));
    expect(result?.items[0]?.name).toBe('VIP buyers');
  });

  /**
   * `Admin\UserGroupController` does not override `indexSortableColumns()`, so
   * only `BaseController`'s default allowlist survives `indexSortBy()`.
   */
  it('forwards only the three whitelisted sort fields', () => {
    expect(USER_GROUP_SORTABLE_COLUMNS).toEqual(['id', 'created_at', 'updated_at']);

    USER_GROUP_SORTABLE_COLUMNS.forEach((field) => {
      service.listRecords({ sort: { field, direction: 'asc' } }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/user-groups'));
      expect(request.request.params.get('sortBy')).toBe(field);
      expect(request.request.params.get('sortDirection')).toBe('asc');
      request.flush(pageEnvelope([]));
    });
  });

  it('drops a sort on any other column instead of sending a field the server ignores', () => {
    ['name', 'member_count', 'is_default', 'description'].forEach((field) => {
      service.listRecords({ sort: { field, direction: 'desc' } }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/user-groups'));
      expect(request.request.params.has('sortBy')).toBe(false);
      expect(request.request.params.has('sortDirection')).toBe(false);
      request.flush(pageEnvelope([]));
    });
  });

  it('serializes dateRange as a real two-element query array, and omits a malformed one', () => {
    service.listRecords({ dateRange: ['2026-01-01', '2026-06-30'] }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/user-groups'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-01-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-06-30');
    request.flush(pageEnvelope([]));

    service.listRecords({ dateRange: undefined }).subscribe();
    const bare = http.expectOne((candidate) => candidate.url === apiUrl('/user-groups'));
    expect(bare.request.params.has('dateRange[0]')).toBe(false);
    bare.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/user-groups'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(7).subscribe();
    const show = http.expectOne(apiUrl('/user-groups/7'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: userGroupRow() });
  });

  it('normalizes the collection envelope from data.data + data.pagination, not meta or items', () => {
    let result: Paginated<UserGroup> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/user-groups'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          data: [userGroupRow()],
          pagination: { total: 18, per_page: 10, current_page: 1, last_page: 2, from: 1, to: 10 },
        },
      });

    expect(result?.items).toHaveLength(1);
    expect(result?.pagination.per_page).toBe(10);
    expect(result?.items[0]?.tenant?.name).toBe('Acme');
  });

  it('shows on /user-groups/{id}', () => {
    let result: UserGroup | undefined;
    service.show(7).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/user-groups/7'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: userGroupRow() });

    expect(result?.id).toBe(7);
    expect(result?.member_count).toBe(24);
  });

  /**
   * No `/user-groups/list-dropdown` route exists anywhere in the module, so the
   * picker projects the real index endpoint rather than 404-ing on the
   * inherited `listDropdown()`.
   */
  it('projects the index endpoint for the picker instead of a non-existent dropdown route', () => {
    let options: Paginated<DropdownOption> | undefined;
    service.listOptions({ search: 'VIP', per_page: 20 }).subscribe((value) => {
      options = value;
    });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/user-groups'));
    expect(request.request.params.get('per_page')).toBe('20');
    expect(request.request.params.get('search')).toBe('VIP');
    request.flush(pageEnvelope([userGroupRow()]));

    expect(options?.items).toEqual([{ id: 7, name: 'VIP buyers' }]);
  });
});

function pageEnvelope(items: readonly UserGroup[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 10,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

function userGroupRow(): UserGroup {
  return {
    id: 7,
    tenant_id: 4,
    name: 'VIP buyers',
    description: 'Repeat wholesale customers',
    is_default: false,
    tenant: { id: 4, name: 'Acme' },
    member_count: 24,
    created_at: '2026-01-04T09:12:44.000000Z',
    updated_at: '2026-02-11T08:01:02.000000Z',
  };
}
