import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { DOCUMENT, DatePipe } from '@angular/common';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { InvoiceSequenceIntegrityRow } from '@domain/models/invoice.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { invoiceSeriesLabels } from '../../invoice-display.util';
import { INVOICE_PERMISSIONS } from '../../invoices.permissions';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { InvoiceSequenceFindingsComponent } from './invoice-sequence-findings.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/** Chip keys for the `gap` boolean — deliberately not an enum: the wire value is a bool. */
const STATE_OK = 'ok';
const STATE_GAP = 'gap';

/**
 * `GET /invoice-sequences/integrity` — the gapless-numbering audit
 * (REQ-078-014). One row per `(tenant_id, series, period)` sequence, comparing
 * the stored counter against the documents actually issued for that period.
 *
 * This is **diagnostics, not CRUD**, and the contract makes that structural:
 *
 * - The response `data` is a **bare array** — `successResponse($generator->
 *   integrityReport())`, no resource and no pagination envelope. So there is no
 *   `ListPageController`, no `app-data-table` pager, and no page-size selector:
 *   the whole report arrives at once and is rendered at once.
 * - The tenant narrowing param is **`tenant_id` (snake_case)**, read straight
 *   off the request rather than through `EloquentFilter` — unlike the `tenantId`
 *   every list filter uses. `InvoicesApiService.sequenceIntegrity()` owns that.
 * - It is gated on `invoices.export`, which on the admin guard buys this report
 *   rather than a download; there is no admin export route at all.
 */
@Component({
  selector: 'app-invoice-sequence-integrity',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    ReactiveFormsModule,
    TranslatePipe,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    DatePipe,
    InvoiceSequenceFindingsComponent,
    StatusChipComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './invoice-sequence-integrity.component.html',
  styleUrl: './invoice-sequence-integrity.component.scss',
})
export class InvoiceSequenceIntegrityComponent {
  private readonly api = inject(InvoicesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  readonly tenantLookup = inject(TenantLookup);

  private readonly loadRequest = new Subject<void>();

  readonly permissions = INVOICE_PERMISSIONS;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly rows = signal<readonly InvoiceSequenceIntegrityRow[]>([]);
  readonly selectedCohort = signal<InvoiceSequenceIntegrityRow | null>(null);
  readonly findingsVersion = signal(0);

  readonly gapRowClass = (row: InvoiceSequenceIntegrityRow): string | null =>
    row.gap ? 'invoice-sequences__row--gap' : null;

  readonly columns = translatedComputed<readonly DataTableColumn<InvoiceSequenceIntegrityRow>[]>(
    () => [
      {
        key: 'tenant_id',
        header: this.i18n.instant('invoices.sequences.columns.tenant'),
        reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
        referenceName: (row) => this.tenantLookup.nameFor(row.tenant_id) ?? null,
      },
      { key: 'series', header: this.i18n.instant('invoices.sequences.columns.series') },
      { key: 'period', header: this.i18n.instant('invoices.sequences.columns.period') },
      {
        key: 'last_number',
        header: this.i18n.instant('invoices.sequences.columns.lastNumber'),
        align: 'end',
      },
      {
        key: 'expected_count',
        header: this.i18n.instant('invoices.sequences.columns.expectedCount'),
        align: 'end',
      },
      { key: 'state', header: this.i18n.instant('invoices.sequences.columns.state') },
      { key: 'audited_at', header: this.i18n.instant('invoices.sequences.snapshotAt') },
      { key: 'policy_version', header: this.i18n.instant('invoices.sequences.policy') },
      { key: 'findings', header: this.i18n.instant('invoices.sequences.findings.title') },
    ],
  );

  /** Narrowing control; `null` means the cross-tenant report. */
  private readonly tenantScope = inject(TenantScopeService);
  readonly tenantScopeLocked = this.tenantScope.isScoped;
  readonly tenantControl = new FormControl<number | null>(null);

  readonly seriesLabels = translatedComputed(() => invoiceSeriesLabels(this.i18n));
  readonly stateLabels = translatedComputed<Readonly<Record<string, string>>>(() => ({
    [STATE_OK]: this.i18n.instant('invoices.sequences.state.ok'),
    [STATE_GAP]: this.i18n.instant('invoices.sequences.state.gap'),
  }));

  readonly tenantId = signal<number | null>(null);
  readonly gapCount = computed(() => this.rows().filter((row) => row.gap).length);
  /** "All tenants" badge whenever the report is unscoped (plan §5.2). */
  readonly isAllTenants = computed(() => this.tenantId() === null);

  readonly tenantSource: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);

  constructor() {
    // The scope lives in the URL, not in component state, so a narrowed report
    // is shareable and survives reload — the same rule every cross-tenant list
    // follows through `ListPageController` (CLAUDE.md, "State and data
    // patterns"). The param is the dashboard-wide camelCase `tenantId`; the
    // snake_case `tenant_id` the endpoint wants is applied at the wire edge by
    // `InvoicesApiService.sequenceIntegrity()`, and never leaks into the URL.
    const initial =
      this.tenantScope.tenantId() ??
      positiveIntegerQueryValue(this.route.snapshot.queryParamMap.get('tenantId'));
    if (this.tenantScopeLocked()) {
      this.tenantControl.disable({ emitEvent: false });
    }
    if (initial !== undefined) {
      this.tenantId.set(initial);
      this.tenantControl.setValue(initial, { emitEvent: false });
    }

    this.tenantControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      const next = value ?? null;
      this.selectedCohort.set(null);
      this.tenantId.set(next);
      void this.router.navigate([], {
        relativeTo: this.route,
        // `null` is Angular's documented "drop this param" value under
        // `merge`; clearing the picker must leave a clean URL, not `?tenantId=`.
        queryParams: { tenantId: next },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      this.loadRequest.next();
    });

    this.loadRequest
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetch()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  retry(): void {
    this.findingsVersion.update((count) => count + 1);
    this.loadRequest.next();
  }

  showFindings(row: InvoiceSequenceIntegrityRow): void {
    this.selectedCohort.set(row);
    this.document.getElementById('invoice-sequence-findings')?.scrollIntoView?.({ block: 'start' });
  }

  clearTenant(): void {
    if (!this.tenantScopeLocked()) {
      this.tenantControl.setValue(null);
    }
  }

  tenantName(row: InvoiceSequenceIntegrityRow): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  periodLabel(period: string): string {
    if (!/^\d{6}$/.test(period)) return period;
    const month = Number(period.slice(4));
    if (month < 1 || month > 12) return period;
    return new Intl.DateTimeFormat(this.i18n.language(), {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(Number(period.slice(0, 4)), month - 1, 1)));
  }

  seriesLabel(row: InvoiceSequenceIntegrityRow): string {
    return this.seriesLabels()[row.series] ?? String(row.series ?? this.emptyValue());
  }

  stateValue(row: InvoiceSequenceIntegrityRow): string {
    return row.gap ? STATE_GAP : STATE_OK;
  }

  emptyValue(): string {
    return this.i18n.instant('invoices.emptyValue');
  }

  private fetch() {
    this.status.set('loading');
    // `undefined`, not `null`: `toQueryParams` drops the key entirely so the
    // unscoped report is requested without a `tenant_id=` parameter at all.
    const tenantId = this.tenantControl.value ?? undefined;

    return this.api.sequenceIntegrity(tenantId).pipe(
      tap((rows) => {
        // A bare array — never a `Paginated<T>`; nothing here is paged.
        this.rows.set(rows ?? []);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.rows.set([]);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
