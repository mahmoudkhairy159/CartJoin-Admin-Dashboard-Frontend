import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { PageStatus } from '@shared/utils/page-status';
import { TenantVendorsApiService } from '../../services/tenant-vendors-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';

@Component({
  selector: 'app-tenant-vendor-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    EntitySelectComponent,
  ],
  templateUrl: './tenant-vendor-form.component.html',
  styleUrl: './tenant-vendor-form.component.scss',
})
export class TenantVendorFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly tenantVendorsApi = inject(TenantVendorsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('ready');
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly tenantSource = tenantPicker(this.tenantsApi, undefined, true);
  readonly vendorSource = (query: { search?: string; per_page?: number; page?: number }) =>
    this.vendorsApi.listDropdown(query.search, query.per_page, query.page, 1);

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    vendor_id: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    commission_percentage: ['', [commissionValidator]],
    notes: ['', [Validators.maxLength(5000)]],
  });

  constructor() {
    const tenantId =
      positiveIntegerQueryValue(this.route.snapshot.queryParamMap.get('tenantId')) ?? null;
    if (!tenantId) {
      return;
    }

    this.form.controls.tenant_id.setValue(tenantId);
    if (this.route.snapshot.queryParamMap.get('lockTenant') === '1') {
      this.form.controls.tenant_id.disable({ emitEvent: false });
    }
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  submit(): void {
    this.submitState.setFormError(null);
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    this.tenantVendorsApi
      .create(
        {
          tenant_id: raw.tenant_id!,
          vendor_id: raw.vendor_id!,
          commission_percentage: raw.commission_percentage,
          notes: raw.notes,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('tenantVendors.form.created');
          void this.router.navigate(['/tenant-vendors'], {
            queryParams: { tenantId: raw.tenant_id, vendorId: raw.vendor_id },
          });
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
          focusFirstInvalidControl(this.form, this.host.nativeElement);
        },
      });
  }

  controlError(controlName: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  backToList(): void {
    void this.router.navigate(['/tenant-vendors'], {
      queryParams: { tenantId: this.form.getRawValue().tenant_id },
    });
  }
}

function commissionValidator(control: { value: string }): { commission: true } | null {
  const value = control.value.trim();
  if (!value) {
    return null;
  }
  return /^(100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/.test(value) ? null : { commission: true };
}
