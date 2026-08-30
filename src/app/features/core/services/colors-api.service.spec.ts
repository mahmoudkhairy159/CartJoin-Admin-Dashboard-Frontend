import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { ColorPayload } from '../models/color.models';
import { ColorsApiService } from './colors-api.service';

describe('ColorsApiService', () => {
  let service: ColorsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ColorsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists colors with title/code filters and never sends search or sortBy', () => {
    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'orange',
        title: 'sunset',
        code: '#FF',
        sort: { field: 'created_at', direction: 'asc' },
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/colors?page=2&per_page=25&title=sunset&code=%23FF'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('maps a generic picker search to title on dropdown requests', () => {
    service.listDropdown('blue').subscribe();

    const request = http.expectOne(apiUrl('/colors/list-dropdown?title=blue&per_page=100'));
    expect(request.request.params.has('search')).toBe(false);
    request.flush(pageEnvelope([{ id: 5, name: 'Blue' }]));
  });

  it('creates and updates with translated title payloads', () => {
    service.createRecord(colorPayload).subscribe();
    const create = http.expectOne(apiUrl('/colors'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(colorPayload);
    create.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );

    service.updateRecord(5, colorPayload).subscribe();
    const update = http.expectOne(apiUrl('/colors/5'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(colorPayload);
    update.flush({ success: true, statusCode: 200, message: 'updated' });
  });
});

const colorPayload: ColorPayload = {
  code: '#FF5733',
  en: { title: 'Sunset orange' },
  ar: { title: 'برتقالي الغروب' },
};

function pageEnvelope<T>(items: readonly T[]) {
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
