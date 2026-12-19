import { Injectable, inject } from '@angular/core';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';

@Injectable({ providedIn: 'root' })
export class CurrencyLookup {
  private readonly api = inject(CurrenciesApiService);
  private readonly cache = inject(ReferenceDataCache);

  private readonly page = this.cache.snapshot(() =>
    this.cache.read('currencies', { per_page: 100, view: 'dropdown' }, () =>
      this.api.listDropdown(),
    ),
  );

  nameFor(id: number | null | undefined): string | undefined {
    if (typeof id !== 'number') return undefined;
    return (
      this.page()
        ?.items.find((entry) => entry.id === id)
        ?.name?.trim() || undefined
    );
  }

  nameWithIdFor(id: number | null | undefined): string | undefined {
    const name = this.nameFor(id);
    return name ? `${name} (${id as number})` : undefined;
  }
}
