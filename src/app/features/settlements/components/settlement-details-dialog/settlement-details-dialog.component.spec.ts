import { SettlementsApiService } from '../../services/settlements-api.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { SettlementDetail } from '../../models/settlement-detail.model';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement } from '@domain/models/settlement.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettlementDetailsDialogComponent } from './settlement-details-dialog.component';

describe('SettlementDetailsDialogComponent', () => {
  let fixture: ComponentFixture<SettlementDetailsDialogComponent>;
  const close = vi.fn();
  let currentRow: Settlement;
  let detailResponse: Subject<SettlementDetail>;

  async function create(
    settlement: Settlement = settlementRow(),
    permissions: readonly PermissionKey[] = [],
  ) {
    currentRow = settlement;
    detailResponse = new Subject<SettlementDetail>();
    TestBed.resetTestingModule();
    close.mockReset();

    await TestBed.configureTestingModule({
      imports: [SettlementDetailsDialogComponent],
      providers: [
        {
          provide: SettlementsApiService,
          useValue: {
            getSettlement: () => detailResponse,
            statementExportSource: () => ({
              start: () => of(undefined),
              status: () => of(undefined),
              download: () => of(new Blob()),
            }),
            listSettlementLines: () =>
              of({
                items: [],
                pagination: { total: 0, current_page: 1, last_page: 1, per_page: 15 },
              }),
          },
        },
        provideNoopAnimations(),
        provideTranslateStub(),
        provideRouter([]),
        { provide: MAT_DIALOG_DATA, useValue: { settlement } },
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 4, name: 'Acme Retail' }])) },
        },
        {
          provide: VendorsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 12, name: 'Nile Traders' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 1, name: 'Egyptian Pound' }])) },
        },
      ],
    }).compileComponents();

    signInWith(permissions);
    fixture = TestBed.createComponent(SettlementDetailsDialogComponent);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await create();
  });

  it('keeps the loaded row visible while detail is unavailable', () => {
    expect(fixture.componentInstance.settlement).toBe(currentRow);
  });

  it('refreshes row data after the detail arrives', async () => {
    expect(fixture.componentInstance.settlement).toBe(currentRow);
    const refreshed = { ...currentRow, net_amount: '999.90', lines_count: 0, lines_summary: [] };
    detailResponse.next(refreshed);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.settlement).toEqual(refreshed);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('999.90');
  });

  it('renders the shared readable name treatment for tenant, vendor and currency', async () => {
    await create(settlementRow(), [
      'settlements.show-all',
      'tenants.show',
      'vendors.show',
      'currencies.show',
    ]);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Acme Retail');
    expect(host.textContent).not.toContain('#4');
    // Payload `vendor_name` leads; the session lookup covers a stale payload.
    expect(host.textContent).toContain('Nile Traders');
    expect(host.textContent).not.toContain('#12');
    expect(host.textContent).toContain('Egyptian Pound');
    expect(host.textContent).not.toContain('#1');
  });

  it('offers private statement export for an authorized closed settlement', async () => {
    await create(settlementRow(), ['settlements.show-all']);
    expect(fixture.nativeElement.querySelector('app-export-button')).not.toBeNull();
    await create(settlementRow(), []);
    expect(fixture.nativeElement.querySelector('app-export-button')).toBeNull();
  });

  it('uses the cached vendor name when the payload carries no name', async () => {
    await create({ ...settlementRow(), vendor_name: null }, []);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).not.toContain('#12');
  });

  it('prints the money strings verbatim inside LTR-isolated figures', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('1240.50');
    expect(host.textContent).toContain('124.05');
    expect(host.textContent).toContain('1116.45');
    expect(host.textContent).toContain('0.00');

    const figure = host.querySelector('.app-money')!;
    expect(figure.tagName.toLowerCase()).toBe('bdi');
    expect(figure.getAttribute('dir')).toBe('ltr');
  });

  it('renders the timeline card with every lifecycle timestamp key', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('settlements.details.timeline');
    expect(host.textContent).toContain('settlements.fields.closedAt');
    expect(host.textContent).toContain('settlements.fields.approvedAt');
    expect(host.textContent).toContain('settlements.fields.disputedAt');
    expect(host.textContent).toContain('settlements.fields.paidAt');
    expect(host.textContent).toContain('settlements.fields.createdAt');
    expect(host.textContent).toContain('settlements.fields.updatedAt');
  });

  it('renders the notes card only when the backend actually set one', async () => {
    const withoutNotes = fixture.nativeElement as HTMLElement;
    expect(withoutNotes.textContent).not.toContain('settlements.fields.approvalNote');

    await create(settlementRow({ approval_note: 'Approved after reconciliation.' }));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'settlements.fields.approvalNote',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Approved after reconciliation.',
    );
  });

  it('replaces the unavailable notice with statement sections', () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-settlement-statement'),
    ).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'settlements.details.linesUnavailable',
    );
  });

  it('closes through the MatDialogRef, changing nothing', () => {
    fixture.componentInstance.close();
    expect(close).toHaveBeenCalledWith();
  });
});

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function settlementRow(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: 501,
    tenant_id: 4,
    vendor_id: 12,
    vendor_name: 'Nile Traders',
    currency_id: 1,
    settlement_number: 'STL-2026-08-0012',
    period_start: '2026-08-01',
    period_end: '2026-08-31',
    gross_amount: '1240.50',
    commission_amount: '124.05',
    net_amount: '1116.45',
    carry_forward_amount: '0.00',
    status: SettlementStatus.CLOSED,
    status_label: 'Closed',
    calculation_hash: 'a1b2c3d4e5f6',
    closed_at: '2026-09-01T00:10:00.000000Z',
    approved_at: null,
    disputed_at: null,
    paid_at: null,
    approval_note: null,
    dispute_reason: null,
    failure_reason: null,
    created_at: '2026-09-01T00:05:00.000000Z',
    updated_at: '2026-09-01T00:10:00.000000Z',
    ...overrides,
  };
}
