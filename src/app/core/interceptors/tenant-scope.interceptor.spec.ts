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

  const cohortGenerationId = 'dba13611-8f9a-4bea-a7b9-875688f03eed';
  const cohortGeneratePath = '/reports/customer-cohorts/generate';
  const cohortStatusPath = `/reports/customer-cohorts/generations/${cohortGenerationId}`;

  it('scopes cohort generation and status in query parameters without changing payload or filters', () => {
    scope.set({ id: 7, name: 'Acme' });
    const body = { period: 'monthly', from: '2026-09-01', to: '2026-11-30' };
    http.post(apiUrl(cohortGeneratePath), body, { params: { locale: 'ar' } }).subscribe();
    const generation = controller.expectOne({
      method: 'POST',
      url: apiUrl(cohortGeneratePath) + '?locale=ar&tenantId=7',
    });
    expect(generation.request.body).toBe(body);
    expect(generation.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(generation.request.params.has('tenant_id')).toBe(false);
    generation.flush({});

    http.get(apiUrl(cohortStatusPath) + '?locale=ar').subscribe();
    const status = controller.expectOne({
      method: 'GET',
      url: apiUrl(cohortStatusPath) + '?locale=ar&tenantId=7',
    });
    expect(status.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(status.request.params.has('tenant_id')).toBe(false);
    status.flush({});
  });

  it('preserves explicit cohort scope in both URL and HttpParams', () => {
    scope.set({ id: 7, name: 'Acme' });
    const url = apiUrl(cohortGeneratePath) + '?tenantId=3&locale=ar';
    const body = { period: 'monthly' };
    http.post(url, body).subscribe();
    const generation = controller.expectOne(url);
    expect(generation.request.params.has('tenantId')).toBe(false);
    expect(generation.request.body).toBe(body);
    generation.flush({});

    http.get(apiUrl(cohortStatusPath), { params: { tenantId: 3, locale: 'en' } }).subscribe();
    const status = controller.expectOne(apiUrl(cohortStatusPath) + '?tenantId=3&locale=en');
    expect(status.request.params.getAll('tenantId')).toEqual(['3']);
    status.flush({});
  });

  it('uses the current tenant for each cohort request and removes scope after clearing selection', () => {
    scope.set({ id: 7, name: 'Acme' });
    http.post(apiUrl(cohortGeneratePath), {}).subscribe();
    controller.expectOne(apiUrl(cohortGeneratePath) + '?tenantId=7').flush({});

    scope.set({ id: 9, name: 'Other store' });
    http.get(apiUrl(cohortStatusPath)).subscribe();
    controller.expectOne(apiUrl(cohortStatusPath) + '?tenantId=9').flush({});

    scope.clear();
    http.get(apiUrl(cohortStatusPath)).subscribe();
    const unscoped = controller.expectOne(apiUrl(cohortStatusPath));
    expect(unscoped.request.params.has('tenantId')).toBe(false);
    expect(unscoped.request.headers.has('X-Tenant-ID')).toBe(false);
    unscoped.flush({});
  });

  it.each([
    ['GET', cohortGeneratePath],
    ['PUT', cohortGeneratePath],
    ['POST', cohortStatusPath],
    ['DELETE', cohortStatusPath],
    ['GET', '/reports/customer-cohorts/generations'],
    ['GET', '/reports/customer-cohorts/generations/not-a-uuid'],
    ['GET', cohortStatusPath + '/download'],
    ['GET', cohortStatusPath + '/extra'],
    ['POST', cohortGeneratePath + '/retry'],
    ['POST', '/reports/revenue/generate'],
  ])('does not broaden cohort scope to %s %s', (method, path) => {
    scope.set({ id: 7, name: 'Acme' });
    http.request(method, apiUrl(path)).subscribe();
    const request = controller.expectOne({ method, url: apiUrl(path) });
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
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
  it('keeps lifecycle snapshot, work and private export scope query-only through switch and clear', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const selection = { from_month: '2026-01', to_month: '2026-11' };
    const requests: readonly (readonly [string, string])[] = [
      ['GET', '/reports/merchant-lifecycle'],
      ['POST', '/reports/merchant-lifecycle/generate'],
      ['GET', `/reports/merchant-lifecycle/generations/${id}`],
      ['POST', '/reports/merchant-lifecycle/export'],
      ['GET', `/reports/merchant-lifecycle/exports/${id}`],
      ['GET', `/reports/merchant-lifecycle/exports/${id}/download`],
    ];
    for (const tenantId of [7, 9, null]) {
      scope.set(tenantId === null ? null : { id: tenantId, name: `Store ${tenantId}` });
      for (const [method, path] of requests) {
        http
          .request(method, apiUrl(path), { body: method === 'POST' ? selection : undefined })
          .subscribe();
        const request = controller.expectOne((r) => r.url === apiUrl(path));
        expect(request.request.params.get('tenantId')).toBe(
          tenantId === null ? null : String(tenantId),
        );
        expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
        if (method === 'POST') expect(request.request.body).toEqual(selection);
        request.flush({});
      }
    }
  });
  it('does not widen lifecycle scoping to malformed IDs, nested suffixes or unsupported methods', () => {
    scope.set({ id: 7, name: 'Store 7' });
    for (const [method, path] of [
      ['GET', '/reports/merchant-lifecycle/generations/not-a-uuid'],
      [
        'GET',
        '/reports/merchant-lifecycle/exports/11111111-1111-4111-8111-111111111111/download/extra',
      ],
      ['POST', '/reports/merchant-lifecycle/generations/11111111-1111-4111-8111-111111111111'],
      ['PUT', '/reports/merchant-lifecycle/generate'],
    ] as const) {
      http.request(method, apiUrl(path)).subscribe();
      const request = controller.expectOne(apiUrl(path));
      expect(request.request.params.has('tenantId')).toBe(false);
      request.flush({});
    }
  });
});
