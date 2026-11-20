import { SessionStore } from '@core/auth/session.store';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrenciesApiService } from './currencies-api.service';
import { CurrencyLookupService } from './currency-lookup.service';

describe('CurrencyLookupService', () => {
  let service: CurrencyLookupService;
  let api: { dropdown: ReturnType<typeof vi.fn> };
  let currentLanguage = 'en';

  beforeEach(() => {
    api = {
      dropdown: vi.fn((query) => of(page([{ id: query.isActive === 1 ? 1 : 2, name: 'USD' }]))),
    };
    currentLanguage = 'en';

    TestBed.configureTestingModule({
      providers: [
        CurrencyLookupService,
        { provide: CurrenciesApiService, useValue: api },
        { provide: I18nService, useValue: { language: () => currentLanguage } },
      ],
    });

    TestBed.inject(SessionStore).setCredential({
      sessionId: 'currency-fixture',
      token: 'test-token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 120_000,
    });
    service = TestBed.inject(CurrencyLookupService);
  });

  it('caches dropdown feeds by locale and active filter, but not by search term', () => {
    service.currencies({ isActive: 1 }).subscribe();
    service.currencies({ isActive: 1 }).subscribe();
    service.currencies().subscribe();
    currentLanguage = 'ar';
    service.currencies({ isActive: 1 }).subscribe();
    service.currencies({ search: 'usd', isActive: 1 }).subscribe();
    service.currencies({ search: 'usd', isActive: 1 }).subscribe();

    expect(api.dropdown).toHaveBeenCalledTimes(5);
    expect(api.dropdown).toHaveBeenNthCalledWith(1, { isActive: 1 });
    expect(api.dropdown).toHaveBeenNthCalledWith(2, {});
    expect(api.dropdown).toHaveBeenNthCalledWith(3, { isActive: 1 });
  });

  it('invalidates all cached currency feeds after a mutation', () => {
    service.currencies({ isActive: 1 }).subscribe();
    service.currencies({ isActive: 1 }).subscribe();
    service.invalidate();
    service.currencies({ isActive: 1 }).subscribe();

    expect(api.dropdown).toHaveBeenCalledTimes(2);
  });
});

function page(items: readonly DropdownOption[]): Paginated<DropdownOption> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}
