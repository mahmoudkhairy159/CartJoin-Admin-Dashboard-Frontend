import { AlertComponent } from '@shared/components/alert/alert.component';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import {
  CommissionReportCategoryRow,
  CommissionReportVendorRow,
  CommissionReports,
} from '@domain/models/commission.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { positiveIntegerQueryValue, stringQueryValue } from '@shared/utils/list-query';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { translatedComputed } from '@core/i18n/translated-computed';

type ReportsStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Each row is an independent currency and holds its own breakdowns. */
@Component({
  selector: 'app-commission-reports',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    DateFieldComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    StatCardComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './commission-reports.component.html',
  styleUrl: './commission-reports.component.scss',
})
export class CommissionReportsComponent {
  private readonly api = inject(CommissionsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly loadRequest = new Subject<void>();

  readonly status = signal<ReportsStatus>('idle');
  readonly errorMessage = signal('errors.generic');
  readonly reports = signal<CommissionReports | null>(null);

  readonly tenantControl = new FormControl<number | null>(null);
  readonly fromControl = new FormControl<string | null>(null);
  readonly toControl = new FormControl<string | null>(null);

  readonly tenantSource: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);

  readonly tenantId = signal<number | null>(null);

  readonly rangeIncomplete = signal(false);

  readonly vendorColumns = translatedComputed<
    readonly DataTableColumn<CommissionReportVendorRow>[]
  >(() => [
    {
      key: 'vendor_id',
      header: this.i18n.instant('commissions.columns.vendor'),
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      // The report query now resolves vendor names; the muted `#id` covers a
      // vendor deleted since the captures.
      referenceName: (row) => row.vendor_name ?? null,
    },
    {
      key: 'commission_count',
      header: this.i18n.instant('commissions.reports.columns.commissionCount'),
      align: 'end',
    },
    {
      key: 'gross_commission',
      header: this.i18n.instant('commissions.reports.columns.grossCommission'),
      align: 'end',
    },
    {
      key: 'gross_base',
      header: this.i18n.instant('commissions.reports.columns.grossBase'),
      align: 'end',
    },
  ]);

  readonly categoryColumns = translatedComputed<
    readonly DataTableColumn<CommissionReportCategoryRow>[]
  >(() => [
    {
      key: 'category_id',
      header: this.i18n.instant('commissions.reports.columns.category'),
      reference: (row) => ({ type: 'category' as const, id: row.category_id }),
    },
    {
      key: 'commission_count',
      header: this.i18n.instant('commissions.reports.columns.commissionCount'),
      align: 'end',
    },
    {
      key: 'gross_commission',
      header: this.i18n.instant('commissions.reports.columns.grossCommission'),
      align: 'end',
    },
  ]);

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const tenantId = positiveIntegerQueryValue(params.get('tenantId')) ?? null;
    const from = stringQueryValue(params.get('from')) ?? null;
    const to = stringQueryValue(params.get('to')) ?? null;

    this.tenantId.set(tenantId);
    this.tenantControl.setValue(tenantId, { emitEvent: false });
    this.fromControl.setValue(from, { emitEvent: false });
    this.toControl.setValue(to, { emitEvent: false });
    this.rangeIncomplete.set(this.invalidRange(from, to));

    this.tenantControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.tenantId.set(value ?? null);
      this.syncUrl();
      this.request();
    });

    this.fromControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onRangeChange());
    this.toControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onRangeChange());

    this.loadRequest
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetch()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  retry(): void {
    this.request();
  }

  clearRange(): void {
    this.fromControl.setValue(null, { emitEvent: false });
    this.toControl.setValue(null, { emitEvent: false });
    this.onRangeChange();
  }

  tenantName(): string {
    const id = this.tenantId();
    return id === null ? '' : (this.tenantLookup.nameFor(id) ?? `#${id}`);
  }

  /** Older commissions can have no frozen category. */
  categoryLabel(row: CommissionReportCategoryRow): string {
    return row.category_id === null
      ? this.i18n.instant('commissions.reports.uncategorised')
      : `#${row.category_id}`;
  }

  private invalidRange(from: string | null, to: string | null): boolean {
    return (from === null) !== (to === null) || (from !== null && to !== null && from > to);
  }

  private onRangeChange(): void {
    const from = this.fromControl.value?.trim() || null;
    const to = this.toControl.value?.trim() || null;
    this.rangeIncomplete.set(this.invalidRange(from, to));
    this.syncUrl();
    this.request();
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      // `null` is Angular's documented "drop this param" value under `merge`.
      queryParams: {
        tenantId: this.tenantId(),
        from: this.fromControl.value?.trim() || null,
        to: this.toControl.value?.trim() || null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private request(): void {
    this.loadRequest.next();
  }

  private fetch() {
    const tenantId = this.tenantId();

    // Constraint 2: never call the endpoint without a tenant. `idle` is a real
    // screen state — the tenant prompt — not an error and not an empty result.
    if (tenantId === null || this.rangeIncomplete()) {
      this.reports.set(null);
      this.status.set('idle');
      return of(undefined);
    }

    const from = this.fromControl.value?.trim() || undefined;
    const to = this.toControl.value?.trim() || undefined;

    this.status.set('loading');

    return this.api.reports({ tenant_id: tenantId, from, to }).pipe(
      tap((response) => {
        if (!Array.isArray(response?.currency_rows)) {
          this.reports.set(null);
          this.errorMessage.set('errors.generic');
          this.status.set('error');
          return;
        }

        this.reports.set(response);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        // The inline `$request->validate()` here answers with Laravel's default
        // shape — `{message, errors}` with **no `statusCode`** — so the mapped
        // status may be absent or 0. Any failure is just "could not load".
        this.errorMessage.set(error.message || 'errors.generic');
        this.reports.set(null);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
