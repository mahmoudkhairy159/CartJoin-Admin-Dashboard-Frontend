import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { TenantAdminOption } from '@domain/models/tenant-admin.model';
import { apiUrl } from '../../../../testing/api-url';
import { TenantAdminsApiService } from './tenant-admins-api.service';

describe('TenantAdminsApiService', () => {
  let service: TenantAdminsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TenantAdminsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists a tenant\'s administrators at tenant-admins/tenant/{tenantId} (R-106)', () => {
    let result: Paginated<TenantAdminOption> | undefined;

    service.listByTenant(7, { page: 1, per_page: 100, search: 'ali' }).subscribe((value) => {
      result = value;
    });

    // Literal segment before the identifier — not tenant-admins/{id}/…
    const request = http.expectOne(
      apiUrl('/tenant-admins/tenant/7?page=1&per_page=100&search=ali'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush(pageEnvelope([adminOption]));

    expect(result?.items[0]).toEqual(adminOption);
  });
});

const adminOption: TenantAdminOption = {
  id: 4,
  name: 'Ali Owner',
  email: 'ali@acme.com',
  image_url: null,
};

function pageEnvelope(items: readonly TenantAdminOption[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: items.length > 0 ? 1 : null,
        to: items.length > 0 ? items.length : null,
      },
    },
  };
}
