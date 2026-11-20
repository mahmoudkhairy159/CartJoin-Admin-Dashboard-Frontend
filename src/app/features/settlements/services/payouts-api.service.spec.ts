import { webcrypto } from 'node:crypto';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { Paginated } from '@core/models/paginated.model';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout } from '@domain/models/payout.model';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { apiUrl } from '../../../../testing/api-url';
import { PayoutsApiService } from './payouts-api.service';

/**
 * `Modules/SettlementPayout/routes/admin-api.php`:
 *
 * ```php
 * Route::get ('payouts',                  'index')   // permission:payouts.reconcile
 * Route::post('payouts/{payout}/hold',    'hold')    // permission:payouts.hold
 * Route::post('payouts/{payout}/release', 'release') // permission:payouts.hold
 * ```
 *
 * No show, no export, no CRUD mutators.
 */
describe('PayoutsApiService', () => {
  let service: PayoutsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.stubGlobal('crypto', webcrypto);
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(PayoutsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  function transitionRequest(path: string) {
    return vi.waitFor(() => http.expectOne(apiUrl(path)));
  }

  it('lists on /payouts with GET, defaulting to page 1 and the controller default per_page', () => {
    service.listRecords().subscribe();

    const request = http.expectOne(apiUrl('/payouts?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(metaEnvelope([]));
  });

  it('sends every key PayoutFilter implements, including both audit queries', () => {
    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'PO-2026',
        tenantId: 4,
        vendorId: 12,
        settlementId: 501,
        currencyId: 1,
        status: PayoutStatus.PROCESSING,
        payoutNumber: 'PO-2026-08-0044',
        transferReference: 'TRF-9911',
        staleProcessing: 24,
        paidMissingEvidence: 1,
        amountRange: ['100.00', '5000.00'],
        dateRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/payouts'));
    const params = request.request.params;

    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('PO-2026');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('vendorId')).toBe('12');
    expect(params.get('settlementId')).toBe('501');
    expect(params.get('currencyId')).toBe('1');
    // PayoutStatus is int-backed — `processing` is 2.
    expect(params.get('status')).toBe('2');
    expect(params.get('payoutNumber')).toBe('PO-2026-08-0044');
    expect(params.get('transferReference')).toBe('TRF-9911');
    // `staleProcessing($hours)` takes an int; `paidMissingEvidence()` takes
    // nothing, so its presence rides as the scalar 1. EloquentFilter drops a
    // filter whose value is empty — neither may go out as ''.
    expect(params.get('staleProcessing')).toBe('24');
    expect(params.get('paidMissingEvidence')).toBe('1');
    expect(params.get('amountRange[0]')).toBe('100.00');
    expect(params.get('amountRange[1]')).toBe('5000.00');
    expect(params.get('dateRange[0]')).toBe('2026-08-01');
    expect(params.get('dateRange[1]')).toBe('2026-08-31');

    request.flush(metaEnvelope([]));
  });

  /** `PayoutRepository::listAll()` orders by `created_at` unconditionally. */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'amount', direction: 'desc' } }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/payouts'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(metaEnvelope([]));
  });

  it('normalizes the `meta` pager envelope, not `pagination`', () => {
    let result: Paginated<Payout> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/payouts'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          data: [payoutRow()],
          meta: { current_page: 1, last_page: 4, per_page: 15, total: 52 },
        },
      });

    expect(result?.items).toHaveLength(1);
    expect(result?.pagination).toEqual({
      total: 52,
      per_page: 15,
      current_page: 1,
      last_page: 4,
      from: null,
      to: null,
    });
  });

  it('keeps amount as the DECIMAL string and the destination snapshot masked as sent', () => {
    let result: Paginated<Payout> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/payouts'))
      .flush(metaEnvelope([payoutRow()]));

    const row = result?.items[0];
    expect(row).toBeDefined();
    expect(row?.amount).toBe('880.00');
    // Pre-masked server-side; there is no unmask endpoint to call.
    expect(row?.destination_snapshot).toEqual({
      provider: 'bank_transfer',
      holder: '****',
      reference: '****4471',
    });
  });

  describe('hold', () => {
    it('POSTs {reason} and an idempotency key to /payouts/{id}/hold', async () => {
      service.hold(77, { reason: 'Suspected duplicate transfer' }).subscribe();

      const request = await transitionRequest('/payouts/77/hold');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ reason: 'Suspected duplicate transfer' });
      expect(request.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
      request.flush({ success: true, statusCode: 200, data: payoutRow() });
    });

    it('sends only `reason` — HoldPayoutRequest validates nothing else', async () => {
      service.hold(77, { reason: 'Fraud review' }).subscribe();

      const request = await transitionRequest('/payouts/77/hold');
      expect(Object.keys(request.request.body as object)).toEqual(['reason']);
      request.flush({ success: true, statusCode: 200, data: payoutRow() });
    });

    it('forwards the form write context so a 403 is rendered inline, not toasted twice', async () => {
      service.hold(77, { reason: 'Fraud review' }, formWriteOptions()).subscribe();

      const request = await transitionRequest('/payouts/77/hold');
      expect(request.request.context.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
      request.flush({ success: true, statusCode: 200, data: payoutRow() });
    });

    it('never attaches X-Tenant-ID — hold targets payouts cross-tenant via findAny()', async () => {
      service.hold(77, { reason: 'Fraud review' }).subscribe();

      const request = await transitionRequest('/payouts/77/hold');
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush({ success: true, statusCode: 200, data: payoutRow() });
    });

    // These two assert the transport only: normalising an HttpErrorResponse
    // into the ApiError shape is the error interceptor's job, covered there.
    // What matters here is that 409 is a real, propagated status on this
    // surface — it is new to this dashboard — and never swallowed.
    it('propagates InvalidPayoutTransitionException as a 409 with the server message', async () => {
      const result = firstValueFrom(service.hold(77, { reason: 'Fraud review' }));

      (await transitionRequest('/payouts/77/hold')).flush(
        {
          success: false,
          statusCode: 409,
          message: 'Payout cannot be held from its current status.',
          errors: { errorCode: ['INVALID_PAYOUT_TRANSITION'] },
        },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(result).rejects.toMatchObject({
        status: 409,
        error: { message: 'Payout cannot be held from its current status.' },
      });
    });

    it('propagates an unknown payout as a 404 — findAny() is unscoped, so 404 means gone', async () => {
      const result = firstValueFrom(service.hold(4242, { reason: 'Fraud review' }));

      (await transitionRequest('/payouts/4242/hold')).flush(
          { success: false, statusCode: 404, message: 'Not found.' },
          { status: 404, statusText: 'Not Found' },
        );

      await expect(result).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('release', () => {
    /**
     * `Admin\PayoutController::release()` takes no FormRequest and reads
     * nothing off the request — sending a body would be inventing a payload.
     */
    it('POSTs to /payouts/{id}/release with no body', async () => {
      service.release(77).subscribe();

      const request = await transitionRequest('/payouts/77/release');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();
      request.flush({ success: true, statusCode: 200, data: payoutRow() });
    });

    it('keeps the release key after an ambiguous transport error', async () => {
      const options = { revision: '2026-11-20T09:00:00Z' };
      service.release(77, options).subscribe({ error: () => undefined });

      const first = await transitionRequest('/payouts/77/release');
      const key = first.request.headers.get('Idempotency-Key');
      first.error(new ProgressEvent('error'));

      service.release(77, options).subscribe();
      const retry = await transitionRequest('/payouts/77/release');
      expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
      retry.flush({ success: true, statusCode: 200, data: payoutRow() });
    });

    it('never attaches X-Tenant-ID', async () => {
      service.release(77).subscribe();

      const request = await transitionRequest('/payouts/77/release');
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush({ success: true, statusCode: 200, data: payoutRow() });
    });

    it('propagates a 409 when the payout is no longer held', async () => {
      const result = firstValueFrom(service.release(77));

      (await transitionRequest('/payouts/77/release')).flush(
        {
          success: false,
          statusCode: 409,
          message: 'Payout is not on hold.',
          errors: { errorCode: ['INVALID_PAYOUT_TRANSITION'] },
        },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(result).rejects.toMatchObject({
        status: 409,
        error: { message: 'Payout is not on hold.' },
      });
    });
  });

  it('exposes payout reads and the two platform hold transitions', () => {
    expect(Object.getOwnPropertyNames(PayoutsApiService.prototype).sort()).toEqual([
      'constructor',
      'history',
      'hold',
      'listRecords',
      'release',
      'transition',
    ]);
  });
});

function metaEnvelope(items: readonly Payout[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      meta: {
        current_page: 1,
        last_page: 1,
        per_page: 15,
        total: items.length,
      },
    },
  };
}

function payoutRow(): Payout {
  return {
    id: 77,
    tenant_id: 4,
    vendor_id: 12,
    settlement_id: 501,
    payout_number: 'PO-2026-08-0044',
    vendor_payout_account_id: 8,
    currency_id: 1,
    destination_snapshot: {
      provider: 'bank_transfer',
      holder: '****',
      reference: '****4471',
    },
    amount: '880.00',
    provider: 'bank_transfer',
    transfer_reference: null,
    proof_reference: null,
    note: null,
    status: PayoutStatus.PROCESSING,
    status_label: 'Processing',
    failure_code: null,
    failure_reason: null,
    hold_reason: null,
    processing_at: '2026-09-02T09:00:00.000000Z',
    transferred_at: null,
    paid_at: null,
    held_at: null,
    failed_at: null,
    cancelled_at: null,
    created_at: '2026-09-01T08:00:00.000000Z',
    updated_at: '2026-09-02T09:00:00.000000Z',
  };
}
