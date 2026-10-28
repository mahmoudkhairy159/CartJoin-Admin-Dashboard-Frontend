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
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { VendorAddress } from '@domain/models/vendor-address.model';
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
import { ListPageController } from '@shared/utils/list-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  VendorAddressFilters,
  VendorAddressListQuery,
  VENDOR_ADDRESS_FILTER_SPEC,
} from '../../models/vendor-address-filters.model';
import { VendorAddressesApiService } from '../../services/vendor-addresses-api.service';
import {
  VendorAddressDialogComponent,
  VendorAddressDialogData,
} from '../../components/vendor-address-dialog/vendor-address-dialog.component';
import { VENDOR_ADDRESS_PERMISSIONS } from '../../vendor-addresses.permissions';
import { vendorAddressTypeVariant } from '../../vendor-address-display.util';
import { vendorAddressColumns, vendorAddressTypeLabels } from './vendor-address-list-view';

@Component({
  selector: 'app-vendor-address-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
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
  templateUrl: './vendor-address-list.component.html',
  styleUrl: './vendor-address-list.component.scss',
})
export class VendorAddressListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly addressesApi = inject(VendorAddressesApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly dialog = inject(MatDialog);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();
  readonly tenantLookup = inject(TenantLookup);

  private list!: ListPageController<VendorAddress, VendorAddressFilters>;
  readonly vendorId = input<number | null>(null);
  readonly vendorName = input<string | null>(null);
  readonly destroyPermission = VENDOR_ADDRESS_PERMISSIONS.destroy;
  readonly createPermission = VENDOR_ADDRESS_PERMISSIONS.create;
  readonly updatePermission = VENDOR_ADDRESS_PERMISSIONS.update;
  readonly emptyActionLabel = computed(() =>
    this.vendorId() !== null &&
    this.permissions.has(this.session.admin()?.role, this.createPermission)
      ? this.i18n.instant('vendorAddresses.actions.create')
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
      ? this.i18n.instant('vendorAddresses.list.title')
      : this.i18n.instant('vendorAddresses.list.scopedTitle', {
          vendor: this.vendorName() ?? `#${this.vendorId()}`,
        }),
  );
  readonly isFiltered = computed(() => this.list.isFiltered());
  readonly typeLabels = translatedComputed(() => vendorAddressTypeLabels(this.i18n));
  readonly typeVariant = vendorAddressTypeVariant;
  readonly columns = translatedComputed(() => vendorAddressColumns(this.i18n, this.tenantLookup));
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      key: 'type',
      label: this.i18n.instant('vendorAddresses.filters.type'),
      options: [
        { label: this.i18n.instant('vendorAddresses.types.legal'), value: VendorAddressType.LEGAL },
        {
          label: this.i18n.instant('vendorAddresses.types.warehouse'),
          value: VendorAddressType.WAREHOUSE,
        },
        {
          label: this.i18n.instant('vendorAddresses.types.office'),
          value: VendorAddressType.OFFICE,
        },
        {
          label: this.i18n.instant('vendorAddresses.types.returns'),
          value: VendorAddressType.RETURNS,
        },
      ],
    },
  ]);

  ngOnInit(): void {
    const vendorId = this.vendorId();
    this.list = new ListPageController<VendorAddress, VendorAddressFilters>(
      {
        // A `vendorId` input is a parent scope exactly like a related-tab
        // scope, so it rides the same immutable channel and `isFiltered` stops
        // needing a hand-written copy of the filter list. `fetch` still reads
        // the signal, so a parent id that changes while this list is mounted
        // reaches the request.
        fixedFilters:
          vendorId === null ? (this.relatedScope ?? undefined) : { ...this.relatedScope, vendorId },
        filters: VENDOR_ADDRESS_FILTER_SPEC,
        fetch: (query) =>
          this.addressesApi.list({
            ...query,
            vendorId: this.vendorId() ?? query.vendorId,
          } as VendorAddressListQuery),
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

  addressLine(address: VendorAddress): string {
    return (
      [address.line1, address.line2, address.postal_code].filter(Boolean).join(', ') ||
      this.i18n.instant('vendorAddresses.detail.emptyValue')
    );
  }

  /** Create and edit share one dialog; `address` absent means create. */
  openDialog(address?: VendorAddress): void {
    if (!address && this.vendorId() === null) return;
    const data: VendorAddressDialogData = {
      vendorId: address?.vendor_id ?? this.vendorId()!,
      vendorName: this.vendorName(),
      address: address ?? null,
    };

    this.dialog
      .open<VendorAddressDialogComponent, VendorAddressDialogData, boolean>(
        VendorAddressDialogComponent,
        {
          data,
          // Wider than the other two dialogs: this form carries a two-column
          // detail block plus the three-level geography cascade, which clips
          // its placeholders at 560px.
          width: '760px',
          maxWidth: '95vw',
          autoFocus: 'dialog',
        },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.list.reload();
        }
      });
  }

  confirmDelete(address: VendorAddress): void {
    this.confirm.run(
      {
        title: 'vendorAddresses.delete.title',
        body: 'vendorAddresses.delete.prompt',
        bodyParams: { id: address.id },
        confirmLabel: 'vendorAddresses.actions.delete',
        destructive: true,
      },
      () => this.addressesApi.destroy(address.id),
      { success: 'vendorAddresses.delete.success', onSuccess: () => this.list.reload() },
    );
  }
}
