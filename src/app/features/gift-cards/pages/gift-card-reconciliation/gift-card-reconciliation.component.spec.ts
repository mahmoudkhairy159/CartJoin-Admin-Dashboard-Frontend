import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GiftCardOperationsApiService } from '../../services/gift-card-operations-api.service';
import { GiftCardReconciliationComponent } from './gift-card-reconciliation.component';

describe('GiftCardReconciliationComponent', () => {
  const pagination = {
    current_page: 1,
    per_page: 25,
    last_page: 1,
    total: 0,
    from: null,
    to: null,
  };

  function configure() {
    const api = {
      cases: vi.fn(() => of({ items: [], pagination })),
      runs: vi.fn(() =>
        of({ runs: { items: [], pagination }, last_successful_run_at: null, can_manage: true }),
      ),
      migrationStatus: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      imports: [GiftCardReconciliationComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: GiftCardOperationsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of({ items: [], pagination }) },
        },
      ],
    });
    const fixture = TestBed.createComponent(GiftCardReconciliationComponent);
    fixture.detectChanges();

    return { api, host: fixture.nativeElement as HTMLElement };
  }

  it('loads server-paged reconciliation cases', () => {
    const { api } = configure();

    expect(api.cases).toHaveBeenCalledWith(
      'reconciliation',
      expect.objectContaining({ page: 1, per_page: 25 }),
    );
  });

  it('shows a separate run list and distinguishes missing run history', () => {
    const { host, api } = configure();
    const runTab = [...host.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('giftCards.operations.runs'),
    );
    runTab?.click();

    expect(api.runs).toHaveBeenCalledWith(1, 25, undefined);
  });
});
