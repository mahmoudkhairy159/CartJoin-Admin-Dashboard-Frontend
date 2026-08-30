import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TagDropdownQuery } from '../models/tag.models';
import { TagsApiService } from './tags-api.service';

@Injectable({ providedIn: 'root' })
export class TagLookupService {
  private readonly api = inject(TagsApiService);
  private readonly cache = new Map<string, Observable<Paginated<DropdownOption> | undefined>>();

  tags(query: TagDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    if (query.search) {
      return this.api.dropdown(query);
    }

    const key = `${query.isActive ?? 'all'}:${query.per_page ?? 'default'}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const request = this.api.dropdown(query).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    this.cache.set(key, request);
    return request;
  }

  invalidate(): void {
    this.cache.clear();
  }
}
