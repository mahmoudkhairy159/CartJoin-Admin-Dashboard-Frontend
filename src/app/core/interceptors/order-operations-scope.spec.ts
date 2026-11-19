import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { apiUrl } from '../../../testing/api-url';
import { tenantScopeInterceptor } from './tenant-scope.interceptor';
const id = '11111111-1111-4111-8111-111111111111';
describe('Admin order operations query-only scope', () => {
  function setup() {
    const scope = signal<number | null>(7);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tenantScopeInterceptor])),
        provideHttpClientTesting(),
        { provide: TenantScopeService, useValue: { tenantId: scope.asReadonly() } },
      ],
    });
    return {
      scope,
      http: TestBed.inject(HttpClient),
      requests: TestBed.inject(HttpTestingController),
    };
  }
  it('scopes snapshots and exact UUID generation/export/download reads without a tenant header', () => {
    const { http, requests } = setup();
    for (const path of [
      'reports/order-operations',
      'reports/order-operations/generations/' + id,
      'reports/order-operations/exports/' + id,
      'reports/order-operations/exports/' + id + '/download',
    ]) {
      http.get(apiUrl('/' + path)).subscribe();
      const r = requests.expectOne((x) => x.url === apiUrl('/' + path));
      expect(r.request.params.get('tenantId')).toBe('7');
      expect(r.request.headers.has('X-Tenant-ID')).toBe(false);
      r.flush({});
    }
    requests.verify();
  });
  it('keeps scope in query only for generation/export and preserves the exact dates body', () => {
    const { http, requests } = setup();
    for (const action of ['generate', 'export']) {
      const body = { from: '2026-10-01', to: '2026-10-31' };
      http.post(apiUrl('/reports/order-operations/' + action), body).subscribe();
      const r = requests.expectOne((x) => x.url === apiUrl('/reports/order-operations/' + action));
      expect(r.request.params.get('tenantId')).toBe('7');
      expect(r.request.body).toEqual(body);
      expect(r.request.headers.has('X-Tenant-ID')).toBe(false);
      r.flush({});
    }
    requests.verify();
  });
  it('does not expand scope to invalid IDs, extra suffixes or other nested paths', () => {
    const { http, requests } = setup();
    for (const path of [
      'reports/order-operations/generations/not-uuid',
      'reports/order-operations/exports/' + id + '/download/extra',
      'reports/order-operations/private',
    ]) {
      http.get(apiUrl('/' + path)).subscribe();
      const r = requests.expectOne(apiUrl('/' + path));
      expect(r.request.params.has('tenantId')).toBe(false);
      r.flush({});
    }
    requests.verify();
  });
  it('preserves explicit tenant scope and reacts to header picker switch/clear', () => {
    const { http, requests, scope } = setup();
    http.get(apiUrl('/reports/order-operations'), { params: { tenantId: 2 } }).subscribe();
    let r = requests.expectOne((x) => x.url === apiUrl('/reports/order-operations'));
    expect(r.request.params.getAll('tenantId')).toEqual(['2']);
    r.flush({});
    scope.set(3);
    http.get(apiUrl('/reports/order-operations/generations/' + id)).subscribe();
    r = requests.expectOne((x) => x.url === apiUrl('/reports/order-operations/generations/' + id));
    expect(r.request.params.get('tenantId')).toBe('3');
    r.flush({});
    scope.set(null);
    http.get(apiUrl('/reports/order-operations/exports/' + id)).subscribe();
    r = requests.expectOne(apiUrl('/reports/order-operations/exports/' + id));
    expect(r.request.params.has('tenantId')).toBe(false);
    r.flush({});
    requests.verify();
  });
});
