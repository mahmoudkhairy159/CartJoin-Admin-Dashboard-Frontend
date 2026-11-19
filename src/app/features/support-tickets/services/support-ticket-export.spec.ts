import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import {
  ExportButtonComponent,
  SyncExportButtonApi,
} from '@shared/components/export-button/export-button.component';
import { syncExportButtonApi } from '@shared/utils/crud-adapters';
import { preserveBlobUrlMethods } from '../../../../testing/blob-url.stub';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { SupportTicketListQuery } from '../models/support-ticket-filters.model';

/**
 * The Support Tickets export, end to end through the shared control.
 *
 * Two things are specific to this route and worth pinning here rather than in
 * the generic sync-export spec:
 *
 * 1. a **zero-row result is `400` JSON inside the blob**, not an empty
 *    spreadsheet (Constraint 10) — it must be surfaced as a message and no file
 *    may be saved;
 * 2. there is **no `throttle:` middleware** on `admin-api.php:19` (unlike
 *    `/coupons/export`), so a 429 is not part of this contract and no cooldown
 *    UI belongs on this screen.
 */
describe('Support ticket export (sync)', () => {
  let fixture: ComponentFixture<ExportButtonComponent>;
  let component: ExportButtonComponent;
  let api: SyncExportButtonApi;
  let anchorClick: ReturnType<typeof vi.fn>;
  let createObjectURL: ReturnType<typeof vi.fn>;

  let restoreBlobUrls: (() => void) | undefined;

  beforeEach(async () => {
    restoreBlobUrls = preserveBlobUrlMethods();
    createObjectURL = vi.fn(() => 'blob:support-tickets');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await TestBed.configureTestingModule({
      imports: [ExportButtonComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    api = { download: vi.fn(() => of(new Blob(['workbook']))) };

    fixture = TestBed.createComponent(ExportButtonComponent);
    fixture.componentRef.setInput('api', api);
    fixture.componentRef.setInput('mode', 'sync');
    fixture.componentRef.setInput('filenamePrefix', 'support_tickets_export');
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    anchorClick.mockRestore();
    restoreBlobUrls?.();
  });

  it('saves the workbook on a successful export', () => {
    component.start();
    fixture.detectChanges();

    expect(api.download).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(component.syncPhase()).toBe('idle');
  });

  it('detects the 400 JSON envelope hiding in the blob and shows it as a message', async () => {
    api.download = vi.fn(() =>
      throwError(() =>
        emptyExportError('No support tickets found matching the specified criteria.'),
      ),
    );

    component.start();
    await flushBlobRead();

    expect(component.syncPhase()).toBe('empty');
    expect(component.syncMessage()).toBe(
      'No support tickets found matching the specified criteria.',
    );
    // Nothing went wrong, so nothing is announced as an alert…
    expect(querySelector('[data-testid="export-status"]')?.getAttribute('role')).toBeNull();
    // …and, critically, no file is written.
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(anchorClick).not.toHaveBeenCalled();
  });

  /** No `throttle:` on this route: the cooldown branch is unreachable here. */
  it('never enters a cooldown, because this export is not throttled', async () => {
    api.download = vi.fn(() => throwError(() => emptyExportError('No support tickets found.')));

    component.start();
    await flushBlobRead();

    expect(component.syncPhase()).not.toBe('cooldown');
    expect(component.cooldownRemaining()).toBe(0);
    expect(querySelector('[data-testid="export-cooldown-remaining"]')).toBeNull();
  });

  /**
   * Constraint 11 at the binding level: the filter getter is read at click
   * time, so the file always matches what the operator is looking at.
   */
  it('reads the live list filters at click time through syncExportButtonApi', () => {
    let query: SupportTicketListQuery = { status: 1 };
    const service = { exportFile: vi.fn(() => of(new Blob())) };
    const bound = syncExportButtonApi(service, () => query);

    bound.download().subscribe();
    expect(service.exportFile).toHaveBeenLastCalledWith({ status: 1 });

    query = { tenantId: 3 };
    bound.download().subscribe();
    expect(service.exportFile).toHaveBeenLastCalledWith({ tenantId: 3 });
  });

  async function flushBlobRead(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
  }

  function querySelector(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});

/**
 * What the interceptor produces for a failed `responseType: 'blob'` request:
 * the platform envelope is still an undecoded `Blob`, carried on `ApiError`.
 */
function emptyExportError(message: string): ApiError {
  return {
    statusCode: 400,
    message: 'errors.generic',
    blob: new Blob([JSON.stringify({ success: false, statusCode: 400, message })]),
  };
}
