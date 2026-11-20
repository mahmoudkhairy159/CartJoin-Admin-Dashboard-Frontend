import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TagDropdownQuery } from '../models/tag.models';
import { TagsApiService } from './tags-api.service';

@Injectable({ providedIn: 'root' })
export class TagLookupService {
  private readonly api = inject(TagsApiService);
  private readonly cache = inject(ReferenceDataCache);

  tags(query: TagDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    if (query.search) {
      return this.api.dropdown(query);
    }

    return this.cache.read('tags', { ...query }, () => this.api.dropdown(query));
  }

  invalidate(): void {
    this.cache.invalidate('tags');
  }
}
