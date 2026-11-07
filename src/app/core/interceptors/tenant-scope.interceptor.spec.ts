import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PAGE_RELOADER } from '@core/platform/page-reloader';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { tenantScopeInterceptor } from './tenant-scope.interceptor';
import { apiUrl } from '../../../testing/api-url';

describe('tenantScopeInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let scope: TenantScopeService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tenantScopeInterceptor])),
        provideHttpClientTesting(),
        { provide: PAGE_RELOADER, useValue: vi.fn() },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    scope = TestBed.inject(TenantScopeService);
  });

  afterEach(() => {
    controller.verify();
    localStorage.clear();
  });

  it('scopes dashboard widgets while a scope is active', () => {
    scope.set({ id: 7, name: 'Acme' });

    http.get(apiUrl('/dashboard/widgets/orders')).subscribe();
    const request = controller.expectOne((candidate) =>
      candidate.url.startsWith(apiUrl('/dashboard/widgets/orders')),
    );

    expect(request.request.params.get('tenantId')).toBe('7');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });

  it('sends nothing extra while unscoped', () => {
    http.get(apiUrl('/users')).subscribe();
    const request = controller.expectOne(apiUrl('/users'));

    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });

  it('leaves an explicit tenantId (a fixed related-list scope) untouched', () => {
    scope.set({ id: 7, name: 'Acme' });

    http.get(apiUrl('/users'), { params: { tenantId: 3 } }).subscribe();
    const request = controller.expectOne((candidate) => candidate.url.startsWith(apiUrl('/users')));

    expect(request.request.params.getAll('tenantId')).toEqual(['3']);
    request.flush({});
  });

  it.each([
    '/tenants',
    '/tenants/list-dropdown',
    '/tenants/7',
    '/auth/me',
    '/me/notifications',
    '/profile',
    '/users/tenant/3',
    '/reports/exports/job-1',
    '/gift-card-security-alerts',
    '/storefront/settings',
  ])('skips %s', (path) => {
    scope.set({ id: 7, name: 'Acme' });

    http.get(apiUrl(path)).subscribe();
    const request = controller.expectOne(apiUrl(path));

    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush({});
  });

  it.each([
    '/invoice-sequences/integrity',
    '/loyalty/reconciliation',
    '/loyalty/risk-alerts',
    '/wallet/overview/insights',
  ])('uses tenant_id for %s', (path) => {
    scope.set({ id: 7, name: 'Acme' });
    http.get(apiUrl(path)).subscribe();

    const request = controller.expectOne(apiUrl(path) + '?tenant_id=7');
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush({});
  });

  it('preserves an explicit snake-case tenant even on an endpoint that accepts both spellings', () => {
    scope.set({ id: 7, name: 'Acme' });
    const url = apiUrl('/wallet/overview') + '?tenant_id=3';
    http.get(url).subscribe();

    controller.expectOne(url).flush({});
  });

  it('queues a report export for the same tenant as the report snapshot', () => {
    scope.set({ id: 7, name: 'Acme' });
    const url = apiUrl('/reports/revenue');
    http.get(url).subscribe();
    http.post(url + '/export', {}).subscribe();

    controller.expectOne({ method: 'GET', url: url + '?tenantId=7' }).flush({});
    controller.expectOne({ method: 'POST', url: url + '/export?tenantId=7' }).flush({});
  });

  it('never scopes resource writes', () => {
    scope.set({ id: 7, name: 'Acme' });

    http.post(apiUrl('/users'), {}).subscribe();
    const request = controller.expectOne(apiUrl('/users'));

    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush({});
  });

  it('ignores non-API requests', () => {
    scope.set({ id: 7, name: 'Acme' });

    http.get('/i18n/en.json').subscribe();
    const request = controller.expectOne('/i18n/en.json');

    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush({});
  });
});
