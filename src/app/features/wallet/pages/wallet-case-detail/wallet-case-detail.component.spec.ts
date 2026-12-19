import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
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
import { WalletCaseDetailComponent } from './wallet-case-detail.component';

const CASE_UUID = '5b0d0c1e-3f2a-4a44-9c8e-8f2d6c1a7b90';

describe('WalletCaseDetailComponent', () => {
  let fixture: ComponentFixture<WalletCaseDetailComponent>;
  let api: { showCase: ReturnType<typeof vi.fn> };
  let dialogOpen: ReturnType<typeof vi.fn>;
  let dialogResult: unknown;
  let navigate: Router['navigate'] & ReturnType<typeof vi.fn>;

  async function configure(
    response: Observable<WalletReconciliationCaseRow | undefined | never>,
    caseId: string = CASE_UUID,
    permissions: Parameters<typeof signInWith>[0] = [
      'wallet.reconciliation.show',
      'wallet.accounts.compliance-freeze',
      'wallet.accounts.compliance-unfreeze',
    ],
  ) {
    TestBed.resetTestingModule();

    api = { showCase: vi.fn(() => response) };
    dialogResult = null;
    dialogOpen = vi.fn(() => ({ afterClosed: () => of(dialogResult) }));
    navigate = vi.fn(() => Promise.resolve(true)) as typeof navigate;

    await TestBed.configureTestingModule({
      imports: [WalletCaseDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WalletApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdown()) } },
        { provide: MatDialog, useValue: { open: dialogOpen } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ caseId })),
            queryParams: of({}),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ caseId }) },
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(Router).navigate = navigate;
    signInWith(permissions);

    fixture = TestBed.createComponent(WalletCaseDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads the case by its UUID and renders it', async () => {
    await configure(of(caseRow()));

    expect(api.showCase).toHaveBeenCalledWith(CASE_UUID);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.title()).toBe(CASE_UUID);
  });

  /**
   * `whereUuid('case')` means a non-UUID never reaches the controller — Laravel
   * answers 404. Failing here spends no request on an outcome that is already
   * known, and the rendered result is identical.
   */
  it('short-circuits a non-UUID route param into the not-found state without a request', async () => {
    await configure(of(caseRow()), '41');

    expect(api.showCase).not.toHaveBeenCalled();
    expect(fixture.componentInstance.status()).toBe('not-found');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'wallet.cases.detail.notFound.title',
    );
  });

  /** 404 means "not found" — never a sign-out (hard rule 3). */
  it('renders the not-found state for a 404 from an unknown UUID', async () => {
    await configure(throwError(() => ({ statusCode: 404, message: 'Not found' }) as ApiError));

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders the not-found state when the envelope carries no case', async () => {
    await configure(of(undefined));

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('renders the error state with the API message and retries on demand', async () => {
    await configure(throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError));

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Boom');

    fixture.componentInstance.reload();
    expect(api.showCase).toHaveBeenCalledTimes(2);
  });

  /** DECIMAL strings, verbatim — never parsed, never subtracted in JS. */
  it('renders the three amounts as money strings, byte for byte', async () => {
    await configure(of(caseRow()));
    const instance = fixture.componentInstance;
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(instance.money('expected_amount')).toBe('500.00');
    expect(instance.money('actual_amount')).toBe('487.50');
    expect(instance.money('difference_amount')).toBe('12.50');
    expect(text).toContain('487.50');
    expect(text).not.toContain('487.5,');
  });

  it('maps the int enums to labels and degrades an unknown code to its raw value', async () => {
    await configure(of(caseRow()));
    expect(fixture.componentInstance.statusLabel()).toBe('wallet.cases.status.open');
    expect(fixture.componentInstance.severityLabel()).toBe('wallet.cases.severity.high');

    await configure(of({ ...caseRow(), severity: 99, status: 99, case_type: 99 }));
    expect(fixture.componentInstance.severityLabel()).toBe('#99');
    expect(fixture.componentInstance.statusLabel()).toBe('#99');
    expect(fixture.componentInstance.severityVariant(99)).toBe('neutral');
    expect(fixture.componentInstance.subtitle()).toBe('#99');
  });

  it('renders NULL enum columns as the em-dash instead of throwing', async () => {
    await configure(of({ ...caseRow(), severity: null, status: null, case_type: null }));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.severityLabel()).toBe('wallet.emptyValue');
    expect(fixture.componentInstance.statusLabel()).toBe('wallet.emptyValue');
  });

  /**
   * `showPlatformCase()` goes through `DB::table()`, so no model cast applies:
   * `evidence` is a raw JSON **string** here and a parsed array on the list
   * route. Both must render, and an unparseable string must survive intact.
   */
  it('normalizes evidence from a raw JSON string and tolerates a non-JSON one', async () => {
    await configure(of({ ...caseRow(), evidence: '{"ledger_sum":"487.50"}' }));
    expect(fixture.componentInstance.evidence()).toEqual({ ledger_sum: '487.50' });

    await configure(of({ ...caseRow(), evidence: 'not json at all' }));
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.evidence()).toBe('not json at all');
  });

  it('renders the raw row generically rather than building UI from its keys', async () => {
    await configure(of(caseRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(actionQuery('[data-testid="wallet-case-raw"]', host)).not.toBeNull();
    expect(actionQuery('[data-testid="wallet-case-evidence"]', host)).not.toBeNull();
  });

  /**
   * `assigned_to_type` is a raw PHP FQCN — the module never calls
   * `enforceMorphMap`. It must be reduced to a known actor kind and never
   * echoed, because echoing it leaks the backend's namespace layout.
   */
  it('reduces an FQCN assignee to an actor label and never renders the class name', async () => {
    await configure(
      of({
        ...caseRow(),
        assigned_to_type: 'Modules\\Admin\\App\\Models\\Admin',
        assigned_to_id: 12,
      }),
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.assigneeActor()).toEqual({
      id: 12,
      type: 'Modules\\Admin\\App\\Models\\Admin',
      name: 'wallet.actors.admin',
    });
    expect(host.textContent).toContain('#12');
    expect(host.textContent).not.toContain('Modules\\Admin');
  });

  it('reads an unmapped actor class as unknown rather than as its class name', async () => {
    await configure(
      of({
        ...caseRow(),
        assigned_to_type: 'Modules\\Wallet\\App\\Models\\Robot',
        assigned_to_id: 5,
      }),
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.assigneeActor()).toEqual({
      id: 5,
      type: 'Modules\\Wallet\\App\\Models\\Robot',
      name: 'wallet.actors.unknown',
    });
    expect(host.textContent).not.toContain('#5');
    expect(host.textContent).not.toContain('Modules\\Wallet');
    expect(host.textContent).not.toContain('Robot');
  });

  it('shows unassigned copy when the case has no assignee', async () => {
    await configure(of(caseRow()));

    expect(fixture.componentInstance.assigneeActor()).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'wallet.cases.fields.unassigned',
    );
  });

  /** The show route's raw SQL datetimes carry no offset; they are still UTC. */
  it('formats an offset-less backend timestamp rather than dropping it', async () => {
    await configure(of({ ...caseRow(), detected_at: '2026-09-01 08:15:00' }));

    expect(fixture.componentInstance.dateTime('detected_at')).not.toBe('wallet.emptyValue');
    expect(fixture.componentInstance.dateTime('resolved_at')).toBe('wallet.emptyValue');
  });

  it('shows the internal account key without linking it', async () => {
    await configure(of(caseRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.accountLabel()).toBe('a0000000-0000-4000-8000-000000000001');
    const types = Array.from(host.querySelectorAll('app-entity-link')).map((element) =>
      element.getAttribute('type'),
    );
    expect(types).toContain('tenant');
    expect(types).not.toContain('wallet-account');
  });

  it('opens the compliance dialogs with the case tenant prefilled', async () => {
    await configure(of(caseRow()));

    fixture.componentInstance.openLifecycleDialog('freeze');
    expect(dialogOpen).toHaveBeenCalledWith(
      AccountFreezeDialogComponent,
      expect.objectContaining({
        data: {
          action: 'freeze',
          tenantId: 4,
          accountPublicId: 'a0000000-0000-4000-8000-000000000001',
        },
      }),
    );

    fixture.componentInstance.openLifecycleDialog('unfreeze');
    expect(dialogOpen).toHaveBeenLastCalledWith(
      AccountFreezeDialogComponent,
      expect.objectContaining({
        data: {
          action: 'unfreeze',
          tenantId: 4,
          accountPublicId: 'a0000000-0000-4000-8000-000000000001',
        },
      }),
    );
  });

  it('re-reads the case only when the dialog closes with a result', async () => {
    await configure(of(caseRow()));
    const before = api.showCase.mock.calls.length;

    fixture.componentInstance.openLifecycleDialog('freeze');
    expect(api.showCase.mock.calls.length).toBe(before);

    dialogResult = { public_id: 'c1f4a2b3-8d55-4e77-b0a1-6f3c9d2e5a10' };
    fixture.componentInstance.openLifecycleDialog('freeze');
    expect(api.showCase.mock.calls.length).toBe(before + 1);
  });

  it('gates each compliance action on its own generated key', async () => {
    await configure(of(caseRow()), CASE_UUID, [
      'wallet.reconciliation.show',
      'wallet.accounts.compliance-freeze',
    ]);
    const host = fixture.nativeElement as HTMLElement;

    expect(actionQuery('[data-testid="wallet-case-freeze"]', host)).not.toBeNull();
    expect(actionQuery('[data-testid="wallet-case-unfreeze"]', host)).toBeNull();
  });

  it('hides both compliance actions from a read-only operator', async () => {
    await configure(of(caseRow()), CASE_UUID, ['wallet.reconciliation.show']);
    const host = fixture.nativeElement as HTMLElement;

    expect(actionQuery('[data-testid="wallet-case-freeze"]', host)).toBeNull();
    expect(actionQuery('[data-testid="wallet-case-unfreeze"]', host)).toBeNull();
  });

  it('navigates back to the queue, not to a wallet root', async () => {
    await configure(of(caseRow()));

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/wallet', 'reconciliation-cases']);
  });
});

function caseRow(): WalletReconciliationCaseRow {
  return {
    id: 41,
    public_id: CASE_UUID,
    account_public_id: 'a0000000-0000-4000-8000-000000000001',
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

function dropdown(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}

function actionQuery(selector: string, root: HTMLElement): Element | null {
  const inline = root.querySelector(selector);
  if (inline) return inline;
  const trigger = root.querySelector<HTMLButtonElement>('.app-detail-header__overflow > button');
  if (trigger?.getAttribute('aria-expanded') === 'false') {
    trigger.click();
    TestBed.tick();
  }
  return (
    document
      .getElementById(trigger?.getAttribute('aria-controls') ?? '')
      ?.querySelector(selector) ?? null
  );
}
