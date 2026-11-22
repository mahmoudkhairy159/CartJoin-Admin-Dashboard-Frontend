import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SETTINGS_REVISION } from '@core/api/settings-revision';
import { apiUrl } from '../../../testing/api-url';
import { FeatureReleasePolicy, FeatureReleasesApiService } from './feature-releases-api.service';

describe('FeatureReleasesApiService', () => {
  const route = '/settings/feature-releases/flash-sales.buyer';
  const policy: FeatureReleasePolicy = {
    enabled: true,
    percentage: 15,
    tenant_ids: [6],
    owner: 'Release operator',
    expires_at: '2027-12-01T09:30:00Z',
  };

  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('previews the selected tenant and draft without a write revision', () => {
    const api = TestBed.inject(FeatureReleasesApiService);
    const http = TestBed.inject(HttpTestingController);
    const outcome = {
      tenant_id: 6,
      configured: { available: true, reason: 'named_tenant', bucket: 68 },
      effective: { available: false, reason: 'deployment_off', bucket: 68 },
    };
    const result = vi.fn();

    api.preview(6, policy).subscribe(result);
    const request = http.expectOne(apiUrl(`${route}/preview`));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ tenant_id: 6, candidate: policy });
    expect(request.request.headers.has(SETTINGS_REVISION)).toBe(false);
    request.flush({ success: true, statusCode: 200, data: outcome });
    expect(result).toHaveBeenCalledWith(outcome);
  });

  it('sends the operator reason and revision zero on the first save', () => {
    const api = TestBed.inject(FeatureReleasesApiService);
    const http = TestBed.inject(HttpTestingController);

    api.update(policy, 'Start the store pilot', 0).subscribe();
    const request = http.expectOne(apiUrl(route));
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get(SETTINGS_REVISION)).toBe('0');
    expect(request.request.body).toEqual({ ...policy, reason: 'Start the store pilot' });
    request.flush({ success: true, statusCode: 200, data: { ...policy, revision: 1 } });
  });
});
