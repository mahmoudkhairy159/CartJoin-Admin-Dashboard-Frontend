import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { GiftCardSecurityAlerts } from '@domain/models/gift-card.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GiftCardSecurityAlertsComponent } from './gift-card-security-alerts.component';

describe('GiftCardSecurityAlertsComponent', () => {
  let fixture: ComponentFixture<GiftCardSecurityAlertsComponent>;
  let api: { securityAlerts: ReturnType<typeof vi.fn> };

  function configure(response: Observable<GiftCardSecurityAlerts | undefined | never>) {
    api = { securityAlerts: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [GiftCardSecurityAlertsComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: GiftCardsApiService, useValue: api },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GiftCardSecurityAlertsComponent);
    fixture.detectChanges();
  }

  function tileValues(): string[] {
    const host = fixture.nativeElement as HTMLElement;
    return Array.from(host.querySelectorAll('.app-stat-card__value')).map(
      (element) => element.textContent?.trim() ?? '',
    );
  }

  it('loads the summary on open with no arguments at all', () => {
    configure(of({ quarantined_cards: 0, raw_code_fields_pending_cleanup: false }));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(api.securityAlerts).toHaveBeenCalledWith();
  });

  /**
   * There is no per-alert record on this surface — the two numbers *are* the
   * alert — so the screen must render tiles, never a list to drill into.
   */
  it('renders two stat tiles rather than an alert list', () => {
    configure(of({ quarantined_cards: 3, raw_code_fields_pending_cleanup: true }));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('app-stat-card').length).toBe(2);
    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelector('app-data-table')).toBeNull();
    expect(host.querySelector('mat-paginator')).toBeNull();
  });

  describe('both flags raised', () => {
    beforeEach(() =>
      configure(of({ quarantined_cards: 3, raw_code_fields_pending_cleanup: true })),
    );

    it('keeps the quarantined count readable with its danger semantics', () => {
      expect(fixture.componentInstance.quarantinedCards()).toBe(3);
      expect(fixture.componentInstance.quarantinedTone()).toBe('danger');
      expect(tileValues()[0]).toBe('3');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.app-stat-card__value--money'),
      ).toBeNull();
    });

    it('keeps the pending raw-code label readable with its warning semantics', () => {
      expect(fixture.componentInstance.rawCodePending()).toBe(true);
      expect(fixture.componentInstance.rawCodeTone()).toBe('warning');
      expect(tileValues()[1]).toBe('giftCards.securityAlerts.rawCode.pending');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.app-stat-card__value--money'),
      ).toBeNull();
    });

    it('lists a next step for each raised flag and no all-clear note', () => {
      const host = fixture.nativeElement as HTMLElement;

      expect(fixture.componentInstance.isClear()).toBe(false);
      expect(host.querySelectorAll('[data-testid="gift-card-security-next-steps"] li').length).toBe(
        2,
      );
      expect(host.querySelector('[data-testid="gift-card-security-clear"]')).toBeNull();
    });
  });

  describe('both flags clear', () => {
    beforeEach(() =>
      configure(of({ quarantined_cards: 0, raw_code_fields_pending_cleanup: false })),
    );

    it('keeps clear-state semantics with primary figures', () => {
      expect(fixture.componentInstance.quarantinedTone()).toBe('success');
      expect(fixture.componentInstance.rawCodeTone()).toBe('success');
      expect(tileValues()[0]).toBe('0');
      expect(tileValues()[1]).toBe('giftCards.securityAlerts.rawCode.cleared');
      expect(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.app-stat-card__value').length,
      ).toBe(2);
    });

    it('shows the all-clear note and no next steps', () => {
      const host = fixture.nativeElement as HTMLElement;

      expect(fixture.componentInstance.isClear()).toBe(true);
      expect(host.querySelector('[data-testid="gift-card-security-clear"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="gift-card-security-next-steps"]')).toBeNull();
    });
  });

  it('handles one flag raised and one clear independently', () => {
    configure(of({ quarantined_cards: 0, raw_code_fields_pending_cleanup: true }));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.quarantinedTone()).toBe('success');
    expect(fixture.componentInstance.rawCodeTone()).toBe('warning');
    expect(fixture.componentInstance.isClear()).toBe(false);
    expect(host.querySelectorAll('[data-testid="gift-card-security-next-steps"] li').length).toBe(
      1,
    );
  });

  it('treats a missing body as a clear summary rather than an error', () => {
    configure(of(undefined));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.quarantinedCards()).toBe(0);
    expect(fixture.componentInstance.rawCodePending()).toBe(false);
  });

  it('renders the error state with the API message and retries on demand', () => {
    configure(throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Boom');
    expect(host.textContent).toContain('giftCards.securityAlerts.error.title');
    expect(host.querySelector('app-stat-card')).toBeNull();

    fixture.componentInstance.retry();
    expect(api.securityAlerts).toHaveBeenCalledTimes(2);
  });
});
