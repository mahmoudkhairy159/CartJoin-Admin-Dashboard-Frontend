import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { ColorDropdownQuery } from '../models/color.models';
import { ColorsApiService } from './colors-api.service';

@Injectable({ providedIn: 'root' })
export class ColorLookupService {
  private readonly api = inject(ColorsApiService);
  private readonly cache = inject(ReferenceDataCache);

  colors(query: ColorDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    if (query.title || query.code) {
      return this.api.dropdown(query);
    }

    return this.cache.read('colors', { ...query }, () => this.api.dropdown(query));
  }

  invalidate(): void {
    this.cache.invalidate('colors');
  }
}
