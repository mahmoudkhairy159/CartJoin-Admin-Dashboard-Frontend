import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { ColorDropdownQuery } from '../models/color.models';
import { ColorsApiService } from './colors-api.service';

@Injectable({ providedIn: 'root' })
export class ColorLookupService {
  private readonly api = inject(ColorsApiService);
  private readonly i18n = inject(I18nService);
  private readonly cache = new Map<string, Observable<Paginated<DropdownOption> | undefined>>();

  colors(query: ColorDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    if (query.title || query.code) {
      return this.api.dropdown(query);
    }

    const key = `${this.i18n.language()}:${query.per_page ?? 'default'}`;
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
