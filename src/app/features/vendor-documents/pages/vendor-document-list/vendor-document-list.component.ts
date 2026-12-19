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
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';
import { VendorDocument } from '@domain/models/vendor-document.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import {
  VendorDocumentFilters,
  VendorDocumentListQuery,
  VENDOR_DOCUMENT_FILTER_SPEC,
} from '../../models/vendor-document-filters.model';
import { VendorDocumentsApiService } from '../../services/vendor-documents-api.service';
import { VENDOR_DOCUMENT_PERMISSIONS } from '../../vendor-documents.permissions';
import {
  VendorDocumentDialogComponent,
  VendorDocumentDialogData,
} from '../../components/vendor-document-dialog/vendor-document-dialog.component';
import {
  vendorDocumentColumns,
  vendorDocumentStatusLabels,
  vendorDocumentStatusVariant,
  vendorDocumentTypeLabels,
} from './vendor-document-list-view';

@Component({
  selector: 'app-vendor-document-list',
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
  templateUrl: './vendor-document-list.component.html',
  styleUrl: './vendor-document-list.component.scss',
})
export class VendorDocumentListComponent implements OnInit {
  private readonly documentsApi = inject(VendorDocumentsApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<VendorDocument, VendorDocumentFilters>;
  readonly vendorId = input.required<number>();
  readonly vendorName = input<string | null>(null);
  readonly documentStatus = VendorDocumentStatus;
  readonly showPermission = VENDOR_DOCUMENT_PERMISSIONS.show;
  readonly createPermission = VENDOR_DOCUMENT_PERMISSIONS.create;
  readonly updatePermission = VENDOR_DOCUMENT_PERMISSIONS.update;
  readonly approvePermission = VENDOR_DOCUMENT_PERMISSIONS.approve;
  readonly rejectPermission = VENDOR_DOCUMENT_PERMISSIONS.reject;
  readonly destroyPermission = VENDOR_DOCUMENT_PERMISSIONS.destroy;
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
    this.i18n.instant('vendorDocuments.list.scopedTitle', {
      vendor: this.vendorName() ?? `#${this.vendorId()}`,
    }),
  );
  readonly isFiltered = computed(() => {
    const query = this.list.query();
    return Boolean(query.search) || query.type !== undefined || query.status !== undefined;
  });
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.createPermission)
      ? this.i18n.instant('vendorDocuments.actions.create')
      : null,
  );
  readonly typeLabels = translatedComputed(() => vendorDocumentTypeLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => vendorDocumentStatusLabels(this.i18n));
  readonly statusVariant = vendorDocumentStatusVariant;
  readonly columns = translatedComputed(() => vendorDocumentColumns(this.i18n));
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      key: 'expiry',
      label: this.i18n.instant('vendorDocuments.expiry.filter'),
      options: [
        { value: 'expired', label: this.i18n.instant('vendorDocuments.expiry.expired') },
        { value: 'expiring', label: this.i18n.instant('vendorDocuments.expiry.expiring') },
        { value: 'undated', label: this.i18n.instant('vendorDocuments.expiry.undated') },
      ],
    },
    {
      key: 'type',
      label: this.i18n.instant('vendorDocuments.filters.type'),
      options: [
        {
          label: this.i18n.instant('vendorDocuments.types.tradeLicense'),
          value: VendorDocumentType.TRADE_LICENSE,
        },
        {
          label: this.i18n.instant('vendorDocuments.types.taxCertificate'),
          value: VendorDocumentType.TAX_CERTIFICATE,
        },
        {
          label: this.i18n.instant('vendorDocuments.types.bankStatement'),
          value: VendorDocumentType.BANK_STATEMENT,
        },
        {
          label: this.i18n.instant('vendorDocuments.types.identityDocument'),
          value: VendorDocumentType.IDENTITY_DOCUMENT,
        },
        {
          label: this.i18n.instant('vendorDocuments.types.other'),
          value: VendorDocumentType.OTHER,
        },
      ],
    },
    {
      key: 'status',
      label: this.i18n.instant('vendorDocuments.filters.status'),
      options: [
        {
          label: this.i18n.instant('vendorDocuments.status.pending'),
          value: VendorDocumentStatus.PENDING,
        },
        {
          label: this.i18n.instant('vendorDocuments.status.approved'),
          value: VendorDocumentStatus.APPROVED,
        },
        {
          label: this.i18n.instant('vendorDocuments.status.rejected'),
          value: VendorDocumentStatus.REJECTED,
        },
      ],
    },
  ]);

  ngOnInit(): void {
    this.list = new ListPageController<VendorDocument, VendorDocumentFilters>(
      {
        filters: VENDOR_DOCUMENT_FILTER_SPEC,
        fetch: (query) =>
          this.documentsApi.list({
            ...query,
            vendorId: this.vendorId(),
          } as VendorDocumentListQuery),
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

  /** Create and edit share one dialog; `document` absent means create. */
  openFile(document: VendorDocument): void {
    this.documentsApi
      .openFile(document.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => this.toast.error(this.i18n.instant('vendorDocuments.list.previewUnavailable')),
      });
  }

  openDialog(document?: VendorDocument): void {
    const data: VendorDocumentDialogData = {
      vendorId: this.vendorId(),
      vendorName: this.vendorName(),
      document: document ?? null,
    };

    this.dialog
      .open<VendorDocumentDialogComponent, VendorDocumentDialogData, boolean>(
        VendorDocumentDialogComponent,
        { data, width: '640px', maxWidth: '95vw', autoFocus: 'dialog' },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.list.reload();
        }
      });
  }

  approve(document: VendorDocument): void {
    this.confirm.run(
      {
        title: 'vendorDocuments.review.approveTitle',
        body: 'vendorDocuments.review.approvePrompt',
        bodyParams: { id: document.id },
        confirmLabel: 'vendorDocuments.actions.approve',
      },
      () => this.documentsApi.approve(document.id),
      { success: 'vendorDocuments.review.approveSuccess', onSuccess: () => this.list.reload() },
    );
  }

  reject(document: VendorDocument): void {
    this.confirm.run(
      {
        title: 'vendorDocuments.review.rejectTitle',
        body: 'vendorDocuments.review.rejectPrompt',
        bodyParams: { id: document.id },
        confirmLabel: 'vendorDocuments.actions.reject',
        destructive: true,
      },
      () => this.documentsApi.reject(document.id),
      { success: 'vendorDocuments.review.rejectSuccess', onSuccess: () => this.list.reload() },
    );
  }

  confirmDelete(document: VendorDocument): void {
    this.confirm.run(
      {
        title: 'vendorDocuments.delete.title',
        body: 'vendorDocuments.delete.prompt',
        bodyParams: { id: document.id },
        confirmLabel: 'vendorDocuments.actions.delete',
        destructive: true,
      },
      () => this.documentsApi.destroy(document.id),
      { success: 'vendorDocuments.delete.success', onSuccess: () => this.list.reload() },
    );
  }
}
