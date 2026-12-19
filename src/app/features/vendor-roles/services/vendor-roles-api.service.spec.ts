import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRole, VendorRoleListItem } from '@domain/models/vendor-role.model';
import { apiUrl } from '../../../../testing/api-url';
import { VendorRolesApiService } from './vendor-roles-api.service';

describe('VendorRolesApiService', () => {
  let service: VendorRolesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VendorRolesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists roles with the vendor scope, search, and three-column sort contract', () => {
    let result: Paginated<VendorRoleListItem> | undefined;
    service
      .list({
        page: 2,
        per_page: 25,
        search: 'owner',
        vendorId: 7,
        sort: { field: 'created_at', direction: 'desc' },
      })
      .subscribe((value) => (result = value));

    const request = http.expectOne(
      apiUrl(
        '/vendor-roles?page=2&per_page=25&search=owner&vendorId=7&sortBy=created_at&sortDirection=desc',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([roleListItem]));
    expect(result?.items[0]?.permission_type).toBe(VendorRolePermissionType.CUSTOM);
    expect(result?.items[0]?.name).toBe('Operations Staff');
  });

  it('drops a sort field outside id/created_at/updated_at even from an untyped caller', () => {
    service.list({ sort: { field: 'name', direction: 'asc' } } as never).subscribe();
    const request = http.expectOne(apiUrl('/vendor-roles'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('loads a vendor-scoped bare collection from GET vendor-roles/all with optional search', () => {
    let result: VendorRoleListItem[] | undefined;
    service.listAll(7, { search: 'ops' }).subscribe((value) => (result = value?.items));

    const request = http.expectOne(
      apiUrl('/vendor-roles/all?vendorId=7&search=ops&page=1&per_page=20'),
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [roleListItem, otherVendorRole],
        pagination: {
          total: [roleListItem, otherVendorRole].length,
          per_page: 20,
          current_page: 1,
          last_page: 1,
        },
      },
    });

    expect(result).toEqual([roleListItem]);
  });

  it('creates a custom role with locale translations and create-only vendor_id', () => {
    const payload = service.toCreatePayload({
      vendor_id: 7,
      en: { name: 'Operations Staff', description: 'Day-to-day ops' },
      ar: { name: 'طاقم العمليات', description: '' },
      permission_type: VendorRolePermissionType.CUSTOM,
      permissions: ['vendor.orders.show', 'vendor.orders.show'],
    });

    service.create(payload).subscribe();
    const request = http.expectOne(apiUrl('/vendor-roles'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      vendor_id: 7,
      en: { name: 'Operations Staff', description: 'Day-to-day ops' },
      ar: { name: 'طاقم العمليات', description: null },
      permission_type: 'custom',
      permissions: ['vendor.orders.show'],
    });
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('omits permissions for an all-permissions payload', () => {
    const payload = service.toCreatePayload({
      vendor_id: 7,
      en: { name: 'Owner', description: null },
      ar: { name: 'المالك', description: null },
      permission_type: VendorRolePermissionType.ALL,
      permissions: ['vendor.orders.show'],
    });

    expect(payload.permission_type).toBe('all');
    expect('permissions' in payload).toBe(false);
    expect(payload.en.name).toBe('Owner');
    expect(payload.ar.name).toBe('المالك');
  });

  it('strips vendor_id on update and sends translations with the grant type as a word', () => {
    const payload = service.toUpdatePayload({
      vendor_id: 99,
      en: { name: 'Catalog Manager', description: null },
      ar: { name: 'مدير الكتالوج', description: null },
      permission_type: VendorRolePermissionType.CUSTOM,
      permissions: ['vendor.orders.update'],
    });

    service.update(4, payload).subscribe();
    const request = http.expectOne(apiUrl('/vendor-roles/4'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.vendor_id).toBeUndefined();
    expect(request.request.body.permission_type).toBe('custom');
    expect(request.request.body.en.name).toBe('Catalog Manager');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('reads the integer permission_type and translations from the detail response', () => {
    let result: VendorRole | undefined;
    service.show(4).subscribe((value) => (result = value));
    http.expectOne(apiUrl('/vendor-roles/4')).flush({
      success: true,
      statusCode: 200,
      data: roleDetail,
    });
    expect(result?.permission_type).toBe(VendorRolePermissionType.CUSTOM);
    expect(result?.name).toBe('Operations Staff');
    expect(result?.translations).toHaveLength(2);
  });

  it('has no callable export surface', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.downloadSyncExport).toBeUndefined();
  });
});

const roleListItem: VendorRoleListItem = {
  id: 4,
  vendor_id: 7,
  name: 'Operations Staff',
  description: 'Day-to-day ops',
  permission_type: VendorRolePermissionType.CUSTOM,
  permissions: ['vendor.orders.show'],
  admins_count: 2,
};

const otherVendorRole: VendorRoleListItem = {
  id: 5,
  vendor_id: 9,
  name: 'Owner',
  description: null,
  permission_type: VendorRolePermissionType.ALL,
  permissions: null,
  admins_count: 1,
};

const roleDetail: VendorRole = {
  ...roleListItem,
  permissions: ['vendor.orders.show'],
  admins_count: 2,
  created_at: '2026-08-20T10:00:00+00:00',
  updated_at: '2026-08-20T10:00:00+00:00',
  translations: [
    { locale: 'en', name: 'Operations Staff', description: 'Day-to-day ops' },
    { locale: 'ar', name: 'طاقم العمليات', description: null },
  ],
};

function pageEnvelope(items: readonly VendorRoleListItem[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 25,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}
