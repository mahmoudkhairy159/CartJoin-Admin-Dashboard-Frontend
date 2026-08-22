import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrencyDropdownQuery } from '../models/currency-filters.model';
import { CurrenciesApiService } from './currencies-api.service';

@Injectable({ providedIn: 'root' })
export class CurrencyLookupService {
  private readonly api = inject(CurrenciesApiService);
  private readonly i18n = inject(I18nService);

  private readonly cache = new Map<string, Observable<Paginated<DropdownOption> | undefined>>();

  currencies(
    query: CurrencyDropdownQuery = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    if (query.search) {
      return this.api.dropdown(query);
    }

    const key = `${this.i18n.language()}:${query.isActive ?? 'all'}:${query.per_page ?? 'default'}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const feed = this.api.dropdown(query).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    this.cache.set(key, feed);
    return feed;
  }

  activeCurrencies(
    query: Omit<CurrencyDropdownQuery, 'isActive'> = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.currencies({ ...query, isActive: 1 });
  }

  invalidate(): void {
    this.cache.clear();
  }
}

