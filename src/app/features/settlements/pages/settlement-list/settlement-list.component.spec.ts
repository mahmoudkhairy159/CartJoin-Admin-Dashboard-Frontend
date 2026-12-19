import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement } from '@domain/models/settlement.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettlementDetailsDialogComponent } from '../../components/settlement-details-dialog/settlement-details-dialog.component';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SettlementListComponent } from './settlement-list.component';

describe('SettlementListComponent', () => {
  let fixture: ComponentFixture<SettlementListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  async function configure(queryParams: Record<string, string> = { page: '1' }) {
    const queryParamMap = convertToParamMap(queryParams);
    api = { listRecords: vi.fn(() => of(page([settlementRow()]))) };

    await TestBed.configureTestingModule({
      imports: [SettlementListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: SettlementsApiService, useValue: api },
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
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of(queryParams),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    signInWith(['settlements.show-all']);
    fixture = TestBed.createComponent(SettlementListComponent);
    fixture.detectChanges();
  });

  it('drives the list request from the URL query', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** The controller honours `per_page`; the repository ignores sort entirely. */
  it('declares the server-honoured page sizes and exposes no sort handles', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect(fixture.componentInstance.defaultPageSize).toBe(15);
    expect('applySort' in fixture.componentInstance).toBe(false);
    expect('sortState' in fixture.componentInstance).toBe(false);
  });

  /** Read-only surface: no create, no export, no row mutation anywhere. */
  it('renders no create, export or mutation control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-settlement"]')).toBeNull();
    expect(host.querySelector('[data-testid="settlement-export"]')).toBeNull();
    expect(host.textContent).not.toContain('settlements.actions.approve');
    expect(host.textContent).not.toContain('settlements.actions.export');
  });

  it('badges the page "all tenants" while no tenantId filter narrows it', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(host.querySelector('[data-testid="settlements-all-tenants"]')).not.toBeNull();
  });

  it('resolves the owning tenant name from the cached cross-tenant lookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme Retail');
    expect(fixture.componentInstance.tenantName(settlementRow())).toBe('Acme Retail');
  });

  /**
   * SET-OPEN-2 (resolved): the row now carries `vendor_name`, so the payload
   * leads the vendor column's `referenceName` resolver and the cell renders
   * the shared name+ID treatment — no bare `#id` while a name exists.
   */
  it('renders the vendor name from the payload without the internal id', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Nile Traders');
    expect(host.textContent).not.toContain('#12');

    const vendorColumn = fixture.componentInstance.columns().find((c) => c.key === 'vendor')!;
    expect(vendorColumn.referenceName!(settlementRow())).toBe('Nile Traders');
    expect(vendorColumn.referenceName!({ ...settlementRow(), vendor_name: null })).toBe(
      'Nile Traders',
    ); // session lookup still covers a stale payload
  });

  it('falls back to #id when the lookup does not know the tenant', () => {
    expect(fixture.componentInstance.tenantName({ ...settlementRow(), tenant_id: 99 })).toBe('#99');
  });

  /**
   * DECIMAL(10,2) arrives as a string and is rendered verbatim — no number
   * pipe, no parseFloat, no locale regrouping that would round a total.
   */
  it('renders money strings verbatim inside LTR-isolated cells', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('1,240.50');
    expect(host.textContent).toContain('1,116.45');

    const amount = host.querySelector('.settlement-list__amount')!;
    expect(amount.tagName.toLowerCase()).toBe('bdi');
    expect(amount.getAttribute('dir')).toBe('ltr');
  });

  it('renders the status through the generated enum map, not the server label', () => {
    const labels = fixture.componentInstance.statusLabels();
    expect(labels[SettlementStatus.CLOSED]).toBe('settlements.status.closed');
    expect(fixture.componentInstance.statusText(settlementRow())).toBe('settlements.status.closed');
    expect(fixture.componentInstance.statusIsKnown(SettlementStatus.CLOSED)).toBe(true);
  });

  it('falls back to the server status_label for a status the generated enum does not know', () => {
    const unknown = { ...settlementRow(), status: 99, status_label: 'Reconciling' };
    expect(fixture.componentInstance.statusIsKnown(unknown.status)).toBe(false);
    expect(fixture.componentInstance.statusText(unknown)).toBe('Reconciling');
  });

  it('links tenant, vendor and currency by their real model ids', () => {
    const columns = fixture.componentInstance.columns();
    const reference = (key: string) =>
      columns.find((column) => column.key === key)!.reference!(settlementRow());

    expect(reference('tenant_name')).toEqual({ type: 'tenant', id: 4 });
    expect(reference('vendor')).toEqual({ type: 'vendor', id: 12 });
    expect(reference('currency')).toEqual({ type: 'currency', id: 1 });
  });

  /** There is no `settlement` entity destination — no admin show route exists. */
  it('emits no anchor to a settlement detail page', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href^="/settlements/"]')).toBeNull();
    expect(fixture.componentInstance.columns().at(-1)).toEqual({
      key: 'actions',
      header: 'table.columns.actions',
      align: 'end',
    });
  });

  it('opens the details dialog from the loaded row without issuing a request', () => {
    const dialog = TestBed.inject(MatDialog);
    const open = vi
      .spyOn(dialog, 'open')
      .mockReturnValue({ afterClosed: () => of(undefined) } as never);
    const before = api.listRecords.mock.calls.length;
    const row = settlementRow();

    fixture.componentInstance.openDetails(row);

    expect(open).toHaveBeenCalledWith(
      SettlementDetailsDialogComponent,
      expect.objectContaining({ data: { settlement: row } }),
    );
    expect(api.listRecords.mock.calls.length).toBe(before);
  });

  it('offers a control for every SettlementFilter key and none it does not implement', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual([
      'tenantId',
      'vendorId',
      'currencyId',
      'status',
      'settlementNumber',
      'periodFrom',
      'periodTo',
      'dateRange',
    ]);
  });
});

function page(items: readonly Settlement[]) {
  return {
    items,
    pagination: { total: items.length, per_page: 15, current_page: 1, last_page: 1 },
  };
}

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function settlementRow(): Settlement {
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
  };
}
