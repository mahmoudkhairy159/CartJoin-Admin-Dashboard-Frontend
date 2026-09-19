import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { WalletReconciliationCaseType } from '@domain/enums/wallet-reconciliation-case-type';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { WalletReconciliationCaseRow } from '@domain/models/wallet.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AccountFreezeDialogComponent } from '../../components/account-freeze-dialog/account-freeze-dialog.component';
import { WalletApiService } from '../../services/wallet-api.service';
import { WalletCaseListComponent } from './wallet-case-list.component';

const CASE_UUID = '5b0d0c1e-3f2a-4a44-9c8e-8f2d6c1a7b90';

describe('WalletCaseListComponent', () => {
  let fixture: ComponentFixture<WalletCaseListComponent>;
  let api: { listCases: ReturnType<typeof vi.fn> };
  let dialogOpen: ReturnType<typeof vi.fn>;
  let dialogResult: unknown;

  async function configure(
    rows: readonly WalletReconciliationCaseRow[] = [caseRow()],
    initialQuery: Record<string, string> = { page: '1' },
  ) {
    // Several cases re-configure mid-test to vary the granted permissions or
    // the row set; the module is already instantiated by then, so it is torn
    // down first rather than reconfigured in place.
    TestBed.resetTestingModule();

    const queryParamMap = convertToParamMap(initialQuery);
    api = { listCases: vi.fn(() => of(page(rows))) };
    dialogResult = null;
    dialogOpen = vi.fn(() => ({ afterClosed: () => of(dialogResult) }));

    await TestBed.configureTestingModule({
      imports: [WalletCaseListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WalletApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdown([])) } },
        { provide: MatDialog, useValue: { open: dialogOpen } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();
  }

  async function create(permissions: Parameters<typeof signInWith>[0]) {
    signInWith(permissions);
    fixture = TestBed.createComponent(WalletCaseListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await configure();
    await create([
      'wallet.reconciliation.show',
      'wallet.accounts.compliance-freeze',
      'wallet.accounts.compliance-unfreeze',
    ]);
  });

  it('requests the queue with the URL query', () => {
    expect(api.listCases).toHaveBeenCalled();
    expect(api.listCases.mock.calls[0]![0].page).toBe(1);
  });

  it('declares the server-honoured page sizes and no sortable column', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50, 100]);
    // `platformCases()` applies a fixed `latest()` and never reads a sort param.
    expect(fixture.componentInstance.sortableColumns).toEqual([]);
  });

  /**
   * `platformCases()` has no search clause on this screen's params builder, so
   * the box is switched off rather than advertising a term never transmitted.
   */
  it('renders no search box', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.filter-bar__search-input')).toBeNull();
  });

  /**
   * Two filters, and only two: `case_type` is dropped by contract and there is
   * no tenant predicate at all on this endpoint.
   */
  it('offers status and severity only — no case type and no tenant filter', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['status', 'severity']);
    expect(keys).not.toContain('caseType');
    expect(keys).not.toContain('case_type');
    expect(keys).not.toContain('tenantId');
  });

  it('never sends case_type on the wire, even from a stray URL param', async () => {
    await configure([caseRow()], { page: '1', case_type: '3', caseType: '3', tenantId: '4' });
    await create(['wallet.reconciliation.show']);

    const query = api.listCases.mock.calls[0]![0] as Record<string, unknown>;
    expect(query['case_type']).toBeUndefined();
    expect(query['caseType']).toBeUndefined();
    expect(query['tenantId']).toBeUndefined();
  });

  it('carries the all-tenants badge — the queue is cross-tenant with no tenant filter', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(host.querySelector('[data-testid="wallet-cases-all-tenants"]')).not.toBeNull();
  });

  /** Money string, rendered verbatim — never parsed to a number. */
  it('renders the difference amount verbatim', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('12.50');
    expect(fixture.componentInstance.difference(caseRow())).toBe('12.50');
  });

  it('maps the int status and severity to labelled chips', () => {
    const instance = fixture.componentInstance;

    expect(instance.statusVariant(WalletReconciliationStatus.OPEN)).toBe('danger');
    expect(instance.statusVariant(WalletReconciliationStatus.INVESTIGATING)).toBe('progress');
    expect(instance.statusVariant(WalletReconciliationStatus.RESOLVED)).toBe('success');
    // A judgement call, not a fixed discrepancy — never coloured as success.
    expect(instance.statusVariant(WalletReconciliationStatus.DISMISSED)).toBe('muted');
    // Four separated hues — rose, amber, sky, gray. The top two rungs have to
    // differ in hue, not only lightness: `caution` (orange) beside `danger`
    // (rose) is near-indistinguishable on the dark palette, and `warning` and
    // `caution` are the closest pair in both themes, so neither may sit on two
    // adjacent rungs.
    expect(instance.severityVariant(WalletReconciliationSeverity.CRITICAL)).toBe('danger');
    expect(instance.severityVariant(WalletReconciliationSeverity.HIGH)).toBe('warning');
    expect(instance.severityVariant(WalletReconciliationSeverity.MEDIUM)).toBe('info');
    expect(instance.severityVariant(WalletReconciliationSeverity.LOW)).toBe('muted');
  });

  /**
   * The rows are raw DB rows with no `*_label`, so a value the backend adds
   * tomorrow must degrade to a neutral chip carrying the raw code — never a
   * blank cell, never a wrong label, never a throw.
   */
  it('degrades an unknown severity to a neutral chip carrying the raw code', async () => {
    await configure([{ ...caseRow(), severity: 99, case_type: 99 }]);
    await create(['wallet.reconciliation.show']);

    const instance = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(instance.severityVariant(99)).toBe('neutral');
    expect(instance.typeLabel({ ...caseRow(), case_type: 99 })).toBe('#99');
    expect(host.textContent).toContain('99');

    const unknownChip = Array.from(host.querySelectorAll('app-status-chip .badge')).find((chip) =>
      chip.textContent?.includes('99'),
    );
    expect(unknownChip).toBeTruthy();
    // Neutral: the plain Tagus badge, with neither the success nor the danger
    // modifier applied.
    expect(Array.from(unknownChip!.classList)).toEqual(['badge']);
  });

  it('renders a null severity as the em-dash rather than an empty chip', async () => {
    await configure([{ ...caseRow(), severity: null, status: null }]);
    await create(['wallet.reconciliation.show']);

    expect(fixture.componentInstance.chipValue(null)).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('wallet.emptyValue');
  });

  /** Case ids are UUIDs — never ints, and never linked when malformed. */
  it('links a UUID reference and drops the anchor for a malformed one', () => {
    const instance = fixture.componentInstance;

    expect(instance.detailLink(caseRow())).toEqual([
      '/wallet',
      'reconciliation-cases',
      CASE_UUID,
    ]);
    expect(instance.detailLink({ ...caseRow(), public_id: '41' })).toBeNull();
    expect(instance.detailLink({ ...caseRow(), public_id: null })).toBeNull();
  });

  it('shows the internal account key without linking it — no route resolves it', () => {
    const instance = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(instance.accountLabel(caseRow())).toBe('#1207');
    const linkTypes = Array.from(host.querySelectorAll('app-entity-link')).map((element) =>
      element.getAttribute('type'),
    );
    expect(linkTypes).not.toContain('wallet-account');
  });

  it('opens the freeze dialog from a row with the owning tenant prefilled', () => {
    fixture.componentInstance.openLifecycleDialog('freeze', caseRow());

    expect(dialogOpen).toHaveBeenCalledWith(
      AccountFreezeDialogComponent,
      expect.objectContaining({ data: { action: 'freeze', tenantId: 4 } }),
    );
  });

  it('reloads the queue only when the dialog closes with a result', () => {
    const before = api.listCases.mock.calls.length;

    fixture.componentInstance.openLifecycleDialog('unfreeze', caseRow());
    expect(api.listCases.mock.calls.length).toBe(before);

    dialogResult = { public_id: 'c1f4a2b3-8d55-4e77-b0a1-6f3c9d2e5a10' };
    fixture.componentInstance.openLifecycleDialog('unfreeze', caseRow());
    expect(api.listCases.mock.calls.length).toBe(before + 1);
  });

  /**
   * Freeze and unfreeze are declared as separate `permission:` middleware on
   * separate routes, so holding one says nothing about holding the other.
   */
  it('gates each compliance action on its own generated key', async () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="wallet-cases-freeze"]'),
    ).not.toBeNull();

    await configure();
    await create(['wallet.reconciliation.show', 'wallet.accounts.compliance-freeze']);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="wallet-cases-freeze"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="wallet-cases-unfreeze"]')).toBeNull();
  });

  it('hides both compliance actions from a read-only operator', async () => {
    await configure();
    await create(['wallet.reconciliation.show']);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="wallet-cases-freeze"]')).toBeNull();
    expect(host.querySelector('[data-testid="wallet-cases-unfreeze"]')).toBeNull();
  });

  it('renders the empty state when the queue is clean', async () => {
    await configure([]);
    await create(['wallet.reconciliation.show']);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'wallet.cases.empty.title',
    );
  });
});

function page(items: readonly WalletReconciliationCaseRow[]): Paginated<WalletReconciliationCaseRow> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      // Restored by `withRequestedPageSize` in the service; the block on the
      // wire carries no `per_page` at all.
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

function caseRow(): WalletReconciliationCaseRow {
  return {
    id: 41,
    public_id: CASE_UUID,
    tenant_id: 4,
    wallet_account_id: 1207,
    case_type: WalletReconciliationCaseType.BALANCE_DRIFT,
    severity: WalletReconciliationSeverity.HIGH,
    status: WalletReconciliationStatus.OPEN,
    deduplication_key: 'balance_drift:1207',
    expected_amount: '500.00',
    actual_amount: '487.50',
    difference_amount: '12.50',
    evidence: { ledger_sum: '487.50' },
    assigned_to_type: null,
    assigned_to_id: null,
    resolution_note: null,
    compensating_ledger_entry_id: null,
    detected_at: '2026-09-01T08:15:00+00:00',
    last_detected_at: '2026-09-04T08:15:00+00:00',
    resolved_at: null,
    created_at: '2026-09-01T08:15:00+00:00',
    updated_at: '2026-09-04T08:15:00+00:00',
  };
}

function dropdown(items: readonly DropdownOption[]): Paginated<DropdownOption> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: null,
      to: null,
    },
  };
}
