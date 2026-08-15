import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { localeInterceptor } from './locale.interceptor';
import { I18nService } from '@core/i18n/i18n.service';

describe('localeInterceptor', () => {
  it('sends Accept-Language from the i18n service', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([localeInterceptor])),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => 'ar' } },
      ],
    });

    TestBed.inject(HttpClient).get('/api/admin/v1/profile').subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/admin/v1/profile');

    expect(request.request.headers.get('Accept-Language')).toBe('ar');
    request.flush({});
  });
});
