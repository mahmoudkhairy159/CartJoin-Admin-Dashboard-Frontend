import { normalizeBackendUtc } from '@shared/pipes/local-date-time.pipe';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendor } from '@domain/models/tenant-vendor.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantVendorsApiService } from '../../services/tenant-vendors-api.service';
import { TENANT_VENDOR_PERMISSIONS } from '../../tenant-vendors.permissions';
import {
  tenantVendorStatusLabels,
  tenantVendorStatusVariant,
} from '../tenant-vendor-list/tenant-vendor-list-view';
import { AlertComponent } from '@shared/components/alert/alert.component';

type TransitionAction = 'approve' | 'suspend' | 'reject' | 'pending';

@Component({
  selector: 'app-tenant-vendor-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    AlertComponent,
    EntityLinkComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './tenant-vendor-detail.component.html',
  styleUrl: './tenant-vendor-detail.component.scss',
})
export class TenantVendorDetailComponent {
  readonly timeline = computed(() => {
    const row = this.tenantVendor();
    if (!row) return [];
    const events = [
      { key: 'tenantVendors.detail.fields.createdAt', at: row.created_at },
      { key: 'tenantVendors.detail.fields.updatedAt', at: row.updated_at },
      { key: 'tenantVendors.detail.fields.approvedAt', at: row.approved_at },
      ...(row.first_approved_at !== row.approved_at
        ? [{ key: 'tenantVendors.detail.fields.firstApprovedAt', at: row.first_approved_at }]
        : []),
    ];
    return events
      .filter((event): event is { key: string; at: string } => !!event.at)
      .sort(
        (a, b) =>
          new Date(normalizeBackendUtc(a.at)).getTime() -
          new Date(normalizeBackendUtc(b.at)).getTime(),
      );
  });
  readonly relatedTabs = computed(() => {
    const row = this.tenantVendor();
    return row
      ? relatedDetailTabs('vendor', row.vendor_id)
          // The link itself is the parent, so the vendor's own tenant links
          // and tenants tabs are noise here.
          .filter((tab) => tab.id !== 'tenant-vendors' && tab.id !== 'tenants')
          // Narrow to this storefront wherever the list's filter spec can
          // carry `tenantId`; the scope key must always be a whitelisted
          // filter (registry invariant), never a blind query param.
          .map((tab) =>
            'tenantId' in tab.filters
              ? { ...tab, scope: { ...tab.scope, tenantId: row.tenant_id } }
              : tab,
          )
      : [];
  });
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly tenantVendorsApi = inject(TenantVendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private readonly commissionSubmit = createAsyncFormSubmit();
  private readonly transitionSubmit = createAsyncFormSubmit();

  readonly tenantVendorStatus = TenantVendorStatus;
  readonly approvePermission = TENANT_VENDOR_PERMISSIONS.approve;
  readonly suspendPermission = TENANT_VENDOR_PERMISSIONS.suspend;
  readonly rejectPermission = TENANT_VENDOR_PERMISSIONS.reject;
  readonly pendingPermission = TENANT_VENDOR_PERMISSIONS.pending;
  readonly commissionPermission = TENANT_VENDOR_PERMISSIONS.commissionUpdate;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly tenantVendor = signal<TenantVendor | null>(null);
  readonly tenantVendorId = signal<number | null>(null);
  readonly commissionBusy = this.commissionSubmit.busy;
  readonly commissionError = this.commissionSubmit.formError;
  readonly transitionBusy = this.transitionSubmit.busy;
  readonly transitionError = this.transitionSubmit.formError;
  readonly statusLabels = computed(() => {
    this.i18n.catalogueVersion();
    return tenantVendorStatusLabels(this.i18n);
  });
  readonly statusVariant = tenantVendorStatusVariant;
  readonly title = computed(() => {
    const row = this.tenantVendor();
    return row
      ? this.i18n.instant('tenantVendors.detail.titleFor', {
          tenant: this.tenantName(row),
          vendor: this.vendorName(row),
        })
      : this.i18n.instant('tenantVendors.detail.title');
  });

  readonly commissionForm = this.fb.group({
    commission_percentage: ['', [Validators.required, commissionValidator]],
  });

  readonly transitionForm = this.fb.group({
    notes: ['', [Validators.maxLength(5000)]],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.tenantVendorId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  reload(): void {
    const id = this.tenantVendorId();
    if (id === null) {
      this.status.set('not-found');
      this.tenantVendor.set(null);
      return;
    }

    const isRefresh = this.tenantVendor()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
      this.tenantVendor.set(null);
    }

    this.tenantVendorsApi
      .show(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (row) => {
          if (!row) {
            this.status.set('not-found');
            this.tenantVendor.set(null);
            return;
          }
          this.patchForms(row);
          this.tenantVendor.set(row);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.tenantVendor.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  transition(action: TransitionAction, row: TenantVendor): void {
    if (!this.transitionSubmit.begin(this.transitionForm)) {
      return;
    }

    this.confirm.run(
      {
        title: `tenantVendors.transitions.${action}.title`,
        body: `tenantVendors.transitions.${action}.prompt`,
        bodyParams: { tenant: this.tenantName(row), vendor: this.vendorName(row) },
        confirmLabel: `tenantVendors.actions.${action}`,
        destructive: action === 'reject' || action === 'suspend',
      },
      () => this.transitionRequest(action, row),
      {
        success: `tenantVendors.transitions.${action}.success`,
        onSuccess: () => {
          this.transitionSubmit.finish();
          this.transitionForm.markAsPristine();
          this.reload();
        },
        onError: (error) => {
          this.transitionSubmit.fail(error, {
            form: this.transitionForm,
            defaultMessage: 'errors.generic',
          });
          return true;
        },
      },
    );
  }

  updateCommission(row: TenantVendor): void {
    if (!this.commissionSubmit.begin(this.commissionForm)) {
      return;
    }

    this.tenantVendorsApi
      .updateCommission(
        row.id,
        { commission_percentage: this.commissionForm.getRawValue().commission_percentage },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.commissionSubmit.finish();
          this.commissionForm.markAsPristine();
          this.toast.success('tenantVendors.commission.success');
          this.reload();
        },
        error: (error: ApiError) => {
          this.commissionSubmit.fail(error, {
            form: this.commissionForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  canApprove(row: TenantVendor): boolean {
    return row.status === TenantVendorStatus.PENDING || row.status === TenantVendorStatus.SUSPENDED;
  }

  canReject(row: TenantVendor): boolean {
    return row.status === TenantVendorStatus.PENDING;
  }

  canSuspend(row: TenantVendor): boolean {
    return row.status === TenantVendorStatus.APPROVED;
  }

  canResetPending(row: TenantVendor): boolean {
    return row.status === TenantVendorStatus.SUSPENDED;
  }

  backToList(): void {
    void this.router.navigate(['/tenant-vendors']);
  }

  tenantName(row: TenantVendor): string {
    return row.tenant?.name ?? `#${row.tenant_id}`;
  }

  vendorName(row: TenantVendor): string {
    return row.vendor?.name ?? `#${row.vendor_id}`;
  }

  value(value: string | number | null | undefined): string {
    return value === null || value === undefined || value === ''
      ? this.i18n.instant('tenantVendors.detail.emptyValue')
      : String(value);
  }

  commissionControlError(): string | null {
    return fieldError(this.commissionForm.controls.commission_percentage);
  }

  transitionNotesError(): string | null {
    return fieldError(this.transitionForm.controls.notes);
  }

  private transitionRequest(
    action: TransitionAction,
    row: TenantVendor,
  ): Observable<void | undefined> {
    const payload = this.transitionForm.getRawValue();
    switch (action) {
      case 'approve':
        return this.tenantVendorsApi.approve(row.id, payload);
      case 'suspend':
        return this.tenantVendorsApi.suspend(row.id, payload);
      case 'reject':
        return this.tenantVendorsApi.reject(row.id, payload);
      case 'pending':
        return this.tenantVendorsApi.markPending(row.id, payload);
    }
  }

  private patchForms(row: TenantVendor): void {
    this.commissionForm.reset({
      commission_percentage: row.commission_percentage ?? '',
    });
    this.transitionForm.reset({
      notes: row.notes ?? '',
    });
    this.commissionForm.markAsPristine();
    this.transitionForm.markAsPristine();
  }
}

function commissionValidator(control: { value: string }): { commission: true } | null {
  const value = control.value.trim();
  return /^(100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/.test(value) ? null : { commission: true };
}
