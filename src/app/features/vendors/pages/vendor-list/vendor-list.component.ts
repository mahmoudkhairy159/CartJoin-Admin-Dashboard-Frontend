import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  signal,
  LOCALE_ID,
  Signal,
  computed,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { VendorListItem } from '@domain/models/vendor.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableColumn,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonApi,
  ExportButtonComponent,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import {
  ImportDialogComponent,
  ImportDialogData,
} from '@shared/components/import-dialog/import-dialog.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { ListPageController } from '@shared/utils/list-page';
import { validateVendorImportFile } from '@shared/validators/vendor.validators';
import { VENDOR_PERMISSIONS } from '../../vendors.permissions';
import { VENDOR_FILTER_SPEC, VendorFilters } from '../../models/vendor-filters.model';
import { createVendorActions } from '../../vendor-actions';
import { buildVendorColumns, buildVendorFilterDefinitions } from './vendor-list-view';
import { SellerApplication, VendorsApiService } from '../../services/vendors-api.service';
import { exportButtonApi, importDialogApi } from '@shared/utils/crud-adapters';

/** The vendors index has no sort parameter (A-001). */
const SORTABLE_COLUMNS: readonly string[] = [];

@Component({
  selector: 'app-vendor-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    MatSlideToggleModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  templateUrl: './vendor-list.component.html',
  styleUrl: './vendor-list.component.scss',
})
export class VendorListComponent {
  private readonly destroyRef = inject(DestroyRef);
  readonly sellerApplications = signal<SellerApplication[]>([]);
  readonly sellerPage = signal(1);
  readonly sellerLastPage = signal(1);
  readonly sellerStatus = signal('');
  readonly sellerBusy = signal(false);
  readonly sellerMessage = translatedComputed(() => {
    const message = this.sellerStatus();
    return message.startsWith('errors.') ? this.i18n.instant(message) : message;
  });
  readonly sellerArabic = computed(() => this.i18n.language() === 'ar');

  loadSellerApplications(page = 1): void {
    if (this.sellerBusy()) return;
    this.sellerBusy.set(true);
    this.sellerStatus.set('');
    this.vendorsApi
      .sellerApplications(page)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.sellerBusy.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.sellerApplications.set(result?.records ?? []);
          this.sellerPage.set(page);
          this.sellerLastPage.set(result?.last_page ?? 1);
        },
        error: (error: Error) => this.sellerStatus.set(error.message),
      });
  }

  reviewSeller(reference: string, approve: boolean): void {
    if (this.sellerBusy()) return;
    this.sellerBusy.set(true);
    this.sellerStatus.set('');
    this.vendorsApi
      .reviewSeller(reference, approve)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.sellerBusy.set(false);
          this.sellerApplications.update((rows) =>
            rows.filter((row) => row.reference !== reference),
          );
          if (approve) this.list.reload();
          this.loadSellerApplications();
        },
        error: (error: Error) => {
          this.sellerStatus.set(error.message);
          this.sellerBusy.set(false);
        },
      });
  }

  private readonly vendorsApi = inject(VendorsApiService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly actions = createVendorActions(this.vendorsApi, this.i18n);

  private readonly list = new ListPageController<VendorListItem, VendorFilters>({
    fetch: (query) => this.vendorsApi.list(query),
    filters: VENDOR_FILTER_SPEC,
  });

  readonly vendorsShowPermission = VENDOR_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: VendorListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.vendorsShowPermission)
      ? ['/vendors', row.id]
      : null;
  readonly vendorsCreatePermission = VENDOR_PERMISSIONS.create;
  readonly vendorsUpdatePermission = VENDOR_PERMISSIONS.update;
  readonly vendorsDestroyPermission = VENDOR_PERMISSIONS.destroy;
  readonly vendorsExportPermission = VENDOR_PERMISSIONS.export;
  readonly vendorsImportPermission = VENDOR_PERMISSIONS.import;
  readonly sortableColumns = SORTABLE_COLUMNS;
  readonly togglingId = this.actions.togglingId;

  readonly exportApi: ExportButtonApi = exportButtonApi(this.vendorsApi, () => this.query());

  readonly importDialogData: ImportDialogData = {
    api: importDialogApi(this.vendorsApi),
    titleKey: 'vendors.import.title',
    overrideLabelKey: 'vendors.import.overrideLabel',
    fileValidator: validateVendorImportFile,
  };

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;

  readonly filterQuery: Signal<FilterBarQuery> = this.list.filterQuery;
  readonly isFiltered = this.list.isFiltered;
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.vendorsCreatePermission)
      ? this.i18n.instant('vendors.actions.create')
      : null,
  );
  readonly activeLabels = this.actions.activeLabels;
  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() =>
    buildVendorFilterDefinitions(this.i18n),
  );
  readonly columns = translatedComputed<readonly DataTableColumn<VendorListItem>[]>(() =>
    buildVendorColumns(this.i18n, this.locale, this.activeLabels()),
  );

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  goToCreate(): void {
    void this.router.navigate(['/vendors/new']);
  }

  openImportDialog(): void {
    this.dialog.open<ImportDialogComponent, ImportDialogData, void>(ImportDialogComponent, {
      data: this.importDialogData,
    });
  }

  retry(): void {
    this.list.retry();
  }

  confirmDelete(vendor: VendorListItem): void {
    this.actions.confirmDelete(vendor, { onSuccess: () => this.list.reload() });
  }

  confirmToggleActive(vendor: VendorListItem, event: MouseEvent): void {
    this.actions.confirmToggleActive(vendor, event, { onSuccess: () => this.list.reload() });
  }
}
