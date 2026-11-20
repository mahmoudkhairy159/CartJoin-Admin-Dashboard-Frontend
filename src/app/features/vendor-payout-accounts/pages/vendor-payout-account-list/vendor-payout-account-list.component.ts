import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  input,
  OnInit,
  Signal,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ToastService } from '@core/notifications/toast.service';
import {
  VendorPayoutAccount,
  VendorPayoutAccountListItem,
} from '@domain/models/vendor-payout-account.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { ListPageController } from '@shared/utils/list-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  VendorPayoutAccountFilters,
  VendorPayoutAccountListQuery,
  VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC,
} from '../../models/vendor-payout-account-filters.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';
import {
  VendorPayoutAccountDialogComponent,
  VendorPayoutAccountDialogData,
} from '../../components/vendor-payout-account-dialog/vendor-payout-account-dialog.component';
import { VendorPayoutAccountVerificationDialogComponent } from '../../components/vendor-payout-account-verification-dialog/vendor-payout-account-verification-dialog.component';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '../../vendor-payout-accounts.permissions';
import {
  vendorPayoutAccountColumns,
  vendorPayoutAccountVerifiedLabels,
} from './vendor-payout-account-list-view';

@Component({
  selector: 'app-vendor-payout-account-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    HasPermissionDirective,
    ActionButtonComponent,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './vendor-payout-account-list.component.html',
  styleUrl: './vendor-payout-account-list.component.scss',
})
export class VendorPayoutAccountListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly payoutApi = inject(VendorPayoutAccountsApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly dialog = inject(MatDialog);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);
  /** Row whose full record is being fetched before its dialog opens. */
  readonly loadingId = signal<number | null>(null);
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<VendorPayoutAccountListItem, VendorPayoutAccountFilters>;
  readonly vendorId = input<number | null>(null);
  readonly vendorName = input<string | null>(null);
  readonly verifyPermission = VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.verify;
  readonly destroyPermission = VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.destroy;
  readonly createPermission = VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.create;
  readonly updatePermission = VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.update;
  readonly emptyActionLabel = computed(() =>
    this.vendorId() !== null &&
    this.permissions.has(this.session.admin()?.role, this.createPermission)
      ? this.i18n.instant('vendorPayoutAccounts.actions.create')
      : null,
  );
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
  readonly title = computed(() =>
    this.vendorId() === null
      ? this.i18n.instant('vendorPayoutAccounts.list.title')
      : this.i18n.instant('vendorPayoutAccounts.list.scopedTitle', {
          vendor: this.vendorName() ?? `#${this.vendorId()}`,
        }),
  );
  readonly isFiltered = computed(() => this.list.isFiltered());
  /** Feeds the tenant filter with tenants approved for this fixed vendor only. */
  readonly tenantSource: EntitySelectSource = (query) =>
    this.vendorId() !== null
      ? this.tenantsApi.listApprovedForVendorDropdown(this.vendorId()!, query.search)
      : this.tenantsApi.listDropdown(query.search);
  readonly verifiedLabels = translatedComputed(() => vendorPayoutAccountVerifiedLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    vendorPayoutAccountColumns(this.i18n, this.tenantLookup),
  );
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      kind: 'entity',
      key: 'tenantId',
      label: this.i18n.instant('vendorPayoutAccounts.filters.tenant'),
      source: this.tenantSource,
    },
    {
      kind: 'text',
      key: 'provider',
      label: this.i18n.instant('vendorPayoutAccounts.filters.provider'),
      dir: 'ltr',
    },
    {
      key: 'isVerified',
      label: this.i18n.instant('vendorPayoutAccounts.filters.verified'),
      options: [
        { label: this.i18n.instant('vendorPayoutAccounts.status.verified'), value: 1 },
        { label: this.i18n.instant('vendorPayoutAccounts.status.unverified'), value: 0 },
      ],
    },
  ]);

  ngOnInit(): void {
    const vendorId = this.vendorId();
    this.list = new ListPageController<VendorPayoutAccountListItem, VendorPayoutAccountFilters>(
      {
        // A `vendorId` input is a parent scope exactly like a related-tab
        // scope, so it rides the same immutable channel and `isFiltered` stops
        // needing a hand-written copy of the filter list. `fetch` still reads
        // the signal, so a parent id that changes while this list is mounted
        // reaches the request.
        fixedFilters:
          vendorId === null ? (this.relatedScope ?? undefined) : { ...this.relatedScope, vendorId },
        filters: VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC,
        fetch: (query) =>
          this.payoutApi.list({
            ...query,
            vendorId: this.vendorId() ?? query.vendorId,
          } as VendorPayoutAccountListQuery),
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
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

  verify(account: VendorPayoutAccountListItem): void {
    this.loadAccount(account.id, (destination) => {
      if (!destination.destination_revision) {
        this.toast.error('vendorPayoutAccounts.verify.revisionUnavailable');
        return;
      }

      this.dialog
        .open(VendorPayoutAccountVerificationDialogComponent, {
          data: destination,
          width: '560px',
          maxWidth: '95vw',
          autoFocus: 'dialog',
        })
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((verified) => {
          if (verified) this.list.reload();
        });
    });
  }

  unverify(account: VendorPayoutAccountListItem): void {
    this.confirm.run(
      {
        title: 'vendorPayoutAccounts.unverify.title',
        body: 'vendorPayoutAccounts.unverify.prompt',
        bodyParams: { id: account.id },
        confirmLabel: 'vendorPayoutAccounts.actions.unverify',
      },
      () => this.payoutApi.unverify(account.id),
      { success: 'vendorPayoutAccounts.unverify.success', onSuccess: () => this.list.reload() },
    );
  }

  /** Create opens straight away; the toolbar button passes no row. */
  openDialog(): void {
    if (this.vendorId() === null) return;
    this.openWith(null);
  }

  /**
   * Editing needs the **unmasked** `external_account_reference`, which list
   * rows never carry (`VendorPayoutAccountCollection` masks it — only a
   * single-record `show` returns it in full). So the row action fetches the
   * record first and opens the dialog with that, rather than pre-filling the
   * form with a masked string the operator would unknowingly save back.
   */
  openEdit(row: VendorPayoutAccountListItem): void {
    this.loadAccount(row.id, (account) => this.openWith(account));
  }

  private loadAccount(id: number, onLoaded: (account: VendorPayoutAccount) => void): void {
    if (this.loadingId() !== null) return;

    this.loadingId.set(id);
    this.payoutApi
      .show(id)
      .pipe(
        finalize(() => this.loadingId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (account: VendorPayoutAccount | undefined) => {
          if (account) {
            onLoaded(account);
          }
        },
        error: (error: ApiError) => this.toast.error(error.message || 'errors.generic'),
      });
  }

  private openWith(account: VendorPayoutAccount | null): void {
    const data: VendorPayoutAccountDialogData = {
      vendorId: account?.vendor_id ?? this.vendorId()!,
      vendorName: this.vendorName(),
      account,
    };

    this.dialog
      .open<VendorPayoutAccountDialogComponent, VendorPayoutAccountDialogData, boolean>(
        VendorPayoutAccountDialogComponent,
        { data, width: '560px', maxWidth: '95vw', autoFocus: 'dialog' },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.list.reload();
        }
      });
  }

  confirmDelete(account: VendorPayoutAccountListItem): void {
    this.confirm.run(
      {
        title: 'vendorPayoutAccounts.delete.title',
        body: 'vendorPayoutAccounts.delete.prompt',
        bodyParams: { id: account.id },
        confirmLabel: 'vendorPayoutAccounts.actions.delete',
        destructive: true,
      },
      () => this.payoutApi.destroy(account.id),
      { success: 'vendorPayoutAccounts.delete.success', onSuccess: () => this.list.reload() },
    );
  }
}
