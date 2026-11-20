import { WalletRunsComponent } from './wallet-runs.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { take } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import {
  WalletAccountLifecycleResult,
  WalletReconciliationCaseRow,
} from '@domain/models/wallet.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  AccountFreezeDialogComponent,
  AccountFreezeDialogData,
  WalletAccountLifecycleAction,
} from '../../components/account-freeze-dialog/account-freeze-dialog.component';
import {
  WALLET_CASE_PAGE_SIZE,
  WALLET_CASE_PAGE_SIZE_OPTIONS,
  WALLET_CASE_SORTABLE_COLUMNS,
  WALLET_CASE_FILTER_SPEC,
  WalletCaseFilters,
  WalletCaseListQuery,
} from '../../models/wallet-case-filters.model';
import { WalletApiService } from '../../services/wallet-api.service';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import {
  isWalletUuid,
  walletCaseSeverityLabels,
  walletCaseSeverityVariant,
  walletCaseStatusLabels,
  walletCaseStatusVariant,
  walletCaseTypeLabels,
  walletChipValue,
} from '../../wallet-display.util';
import { walletCaseColumns, walletCaseFilters } from '../wallet-case-list-view';

@Component({
  selector: 'app-wallet-case-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WalletRunsComponent,
    RouterLink,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-case-list.component.html',
  styleUrl: './wallet-case-list.component.scss',
})
export class WalletCaseListComponent implements OnInit {
  private readonly api = inject(WalletApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  readonly tenantLookup = inject(TenantLookup);
  private readonly tenantsApi = inject(TenantsApiService);

  readonly permissions = WALLET_PERMISSIONS;
  readonly pageSizeOptions = WALLET_CASE_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = WALLET_CASE_PAGE_SIZE;
  /** Empty by contract: `platformCases()` never reads a sort param. */
  readonly sortableColumns = WALLET_CASE_SORTABLE_COLUMNS;

  private list!: ListPageController<WalletReconciliationCaseRow, WalletCaseFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<WalletReconciliationCaseRow, WalletCaseFilters>(
      {
        fetch: (query: WalletCaseListQuery) => this.api.listCases(query),
        filters: WALLET_CASE_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly statusLabels = translatedComputed(() => walletCaseStatusLabels(this.i18n));
  readonly severityLabels = translatedComputed(() => walletCaseSeverityLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => walletCaseTypeLabels(this.i18n));

  readonly columns = translatedComputed(() =>
    walletCaseColumns(this.i18n, this.locale, this.tenantLookup),
  );

  readonly filterDefinitions = translatedComputed(() => walletCaseFilters(this.i18n, query => this.tenantsApi.listDropdown(query.search)));

  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  chipValue = walletChipValue;
  statusVariant = walletCaseStatusVariant;
  severityVariant = walletCaseSeverityVariant;

  tenantName(row: WalletReconciliationCaseRow): string {
    return typeof row.tenant_id === 'number'
      ? (this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`)
      : this.emptyValue();
  }

  /** The internal account key — displayed, never linked; no route resolves it. */
  accountLabel(row: WalletReconciliationCaseRow): string {
    return typeof row.wallet_account_id === 'number'
      ? `#${row.wallet_account_id}`
      : this.emptyValue();
  }

  typeLabel(row: WalletReconciliationCaseRow): string {
    return typeof row.case_type === 'number'
      ? (this.typeLabels()[row.case_type] ?? `#${row.case_type}`)
      : this.emptyValue();
  }

  /**
   * The chip's text. Resolved here rather than handed to `app-status-chip` as a
   * `labelMap`, so the "unknown code" fallback lives in one place: an int the
   * backend adds tomorrow shows as `#11`, not as a blank chip.
   */
  severityLabel(row: WalletReconciliationCaseRow): string {
    const value = walletChipValue(row.severity);
    return value === null ? this.emptyValue() : (this.severityLabels()[value] ?? `#${value}`);
  }

  statusLabel(row: WalletReconciliationCaseRow): string {
    const value = walletChipValue(row.status);
    return value === null ? this.emptyValue() : (this.statusLabels()[value] ?? `#${value}`);
  }

  reference(row: WalletReconciliationCaseRow): string {
    return typeof row.public_id === 'string' && row.public_id ? row.public_id : this.emptyValue();
  }

  difference(row: WalletReconciliationCaseRow): string {
    // Money string, verbatim.
    return typeof row.difference_amount === 'string' ? row.difference_amount : this.emptyValue();
  }

  /**
   * The detail commands for a row, or `null` when its `public_id` is missing or
   * not a UUID — `whereUuid('case')` would answer 404 for anything else, so the
   * anchor is dropped rather than pointed at a guaranteed failure.
   */
  /** Whole-row destination for the shared data table; mirrors the row's View link. */
  readonly rowLinkFor = (row: WalletReconciliationCaseRow): (string | number)[] | null =>
    this.detailLink(row);

  detailLink(row: WalletReconciliationCaseRow): (string | number)[] | null {
    return typeof row.public_id === 'string' && isWalletUuid(row.public_id)
      ? ['/wallet', 'reconciliation-cases', row.public_id]
      : null;
  }

  emptyValue(): string {
    return this.i18n.instant('wallet.emptyValue');
  }

  openLifecycleDialog(
    action: WalletAccountLifecycleAction,
    row: WalletReconciliationCaseRow,
  ): void {
    if (!row.account_public_id) return;
    const data: AccountFreezeDialogData = {
      accountPublicId: row.account_public_id,
      action,
      tenantId: typeof row.tenant_id === 'number' ? row.tenant_id : null,
    };

    this.dialog
      .open<
        AccountFreezeDialogComponent,
        AccountFreezeDialogData,
        WalletAccountLifecycleResult | null
      >(AccountFreezeDialogComponent, { data, width: '520px', autoFocus: 'first-tabbable' })
      .afterClosed()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          this.list.reload();
        }
      });
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }
}
