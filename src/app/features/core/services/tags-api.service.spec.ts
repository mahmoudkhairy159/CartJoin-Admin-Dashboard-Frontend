import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { apiUrl } from '../../../../testing/api-url';
import { Tag } from '../models/tag.models';
import { TagsApiService } from './tags-api.service';

describe('TagsApiService', () => {
  let service: TagsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TagsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists tags with only search, isActive, paging, and whitelisted sort params', () => {
    let result: Paginated<Tag> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'featured',
        isActive: 0,
        sort: { field: 'created_at', direction: 'asc' },
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl(
        '/tags?page=2&per_page=25&search=featured&isActive=0&sortBy=created_at&sortDirection=asc',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([tagRow]));

    expect(result?.items).toEqual([tagRow]);
  });

  it('drops unsupported sort fields', () => {
    service.listRecords({ sort: { field: 'name', direction: 'asc' } }).subscribe();

    const request = http.expectOne(apiUrl('/tags'));
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never sends id in an update payload', () => {
    service
      .updateRecord(7, { id: 99, name: 'Featured', is_active: 1 } as {
        id: number;
        name: string;
        is_active: 1;
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/tags/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ name: 'Featured', is_active: 1 });
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('loads the paginated dropdown with explicit per_page', () => {
    service.dropdown({ search: 'feat', isActive: 1 }).subscribe();

    const request = http.expectOne(
      apiUrl('/tags/list-dropdown?search=feat&isActive=1&per_page=100'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([{ id: 7, name: 'Featured' }]));
  });
});

const tagRow: Tag = {
  id: 7,
  name: 'Featured',
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  updated_at: '2026-08-01T10:00:00+00:00',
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
