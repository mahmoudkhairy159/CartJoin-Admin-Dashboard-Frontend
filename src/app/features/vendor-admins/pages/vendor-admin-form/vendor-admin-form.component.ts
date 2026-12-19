import { DEFAULT_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import { Paginated } from '@core/models/paginated.model';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, distinctUntilChanged, map, of, startWith } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { VendorAdminAddressType } from '@domain/enums/vendor-admin-address-type';
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { VendorRolesApiService } from '@features/vendor-roles/services/vendor-roles-api.service';
import { vendorRoleOptions } from '@features/vendor-roles/vendor-role-label';
import { VENDOR_ROLE_PERMISSIONS } from '@features/vendor-roles/vendor-roles.permissions';
import {
  VendorsApiService,
  activeVendorPicker,
} from '@features/vendors/services/vendors-api.service';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { dateBeforeTodayMax } from '@shared/utils/picker-value';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { GeoCascadeComponent } from '@features/geo/components/geo-cascade/geo-cascade.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { emptyPaginated, positiveIntegerQueryValue } from '@shared/utils/list-query';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  adminEmailValidators,
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
  optionalAdminBirthDateValidators,
} from '@shared/validators/admin-auth.validators';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  VendorAdminFormValue,
  toVendorAdminCreatePayload,
  toVendorAdminUpdatePayload,
} from './vendor-admin-form-payload';

@Component({
  selector: 'app-vendor-admin-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    DateFieldComponent,
    EntitySelectComponent,
    GeoCascadeComponent,
    PasswordFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    HasPermissionDirective,
  ],
  templateUrl: './vendor-admin-form.component.html',
  styleUrl: './vendor-admin-form.component.scss',
})
export class VendorAdminFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly adminsApi = inject(VendorAdminsApiService);
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly submitState = createAsyncFormSubmit();
  private roleOptionsSubscription: Subscription | null = null;
  private patching = false;

  readonly addressType = VendorAdminAddressType;
  readonly createRolePermission = VENDOR_ROLE_PERMISSIONS.create;
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly adminId = signal<number | null>(null);
  readonly birthDateMax = dateBeforeTodayMax();
  readonly roleAvailability = signal<'needs-vendor' | 'loading' | 'available' | 'empty' | 'error'>(
    'needs-vendor',
  );
  readonly selectedRole = signal<DropdownOption | null>(null);
  private readonly rolePage = signal<Paginated<DropdownOption> | undefined>(undefined);
  readonly vendorLocked = signal(false);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreate = computed(() => this.adminId() === null);
  readonly titleKey = computed(() =>
    this.isCreate() ? 'vendorAdmins.form.createTitle' : 'vendorAdmins.form.editTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.isCreate() ? 'vendorAdmins.actions.save' : 'vendorAdmins.actions.update',
  );
  readonly passwordLabelKey = computed(() =>
    this.isCreate() ? 'vendorAdmins.form.fields.password' : 'vendorAdmins.form.fields.newPassword',
  );
  readonly vendorSource: EntitySelectSource = activeVendorPicker(this.vendorsApi);
  readonly roleSource: EntitySelectSource = (query) => {
    const vendorId = this.form.controls.vendor_id.value;
    if (!vendorId) return of(emptyPaginated<DropdownOption>(query));
    const initial = this.rolePage();
    if (
      initial &&
      !query.search &&
      (query.page ?? 1) === 1 &&
      query.per_page === initial.pagination.per_page
    ) {
      return of(initial);
    }
    return this.readRolePage(vendorId, query);
  };

  readonly form = this.fb.group({
    vendor_id: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    role_id: this.fb.control<number | null>(null),
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(256)]],
    phone: ['', [Validators.required, Validators.pattern(/^\+?\d{10,14}$/)]],
    email: ['', [...adminEmailValidators(), Validators.maxLength(255)]],
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
    is_active: this.fb.control<0 | 1>(1),
    is_owner: this.fb.control<0 | 1>(0),
    profile: this.fb.group({
      preferred_locale: [''],
      bio: ['', [Validators.maxLength(1000)]],
      date_of_birth: ['', optionalAdminBirthDateValidators()],
      gender: this.fb.control<number | null>(null),
      nationality: ['', [Validators.maxLength(100)]],
      national_id: ['', [Validators.maxLength(50)]],
    }),
    address: this.fb.group({
      type: this.fb.control<VendorAdminAddressType | null>(null),
      label: ['', [Validators.maxLength(255)]],
      phone: [''],
      address: ['', [Validators.maxLength(5000)]],
      postal_code: ['', [Validators.maxLength(255)]],
      // Geography. All three are optional to the platform, but they must agree
      // with each other when supplied — the cascade enforces that by clearing
      // every level below a changed parent.
      country_id: this.fb.control<number | null>(null),
      state_id: this.fb.control<number | null>(null),
      city_id: this.fb.control<number | null>(null),
    }),
  });

  constructor() {
    this.form.controls.password_confirmation.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.password.updateValueAndValidity({ onlySelf: true }));

    this.form.controls.vendor_id.valueChanges
      .pipe(
        startWith(this.form.controls.vendor_id.value),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((vendorId) => {
        if (!this.patching) {
          this.form.controls.role_id.setValue(null);
          if (vendorId !== null) this.form.controls.role_id.markAsDirty();
        }
        this.loadRoleOptions(vendorId);
      });

    this.form.controls.address.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((address) => {
        const hasAddressValue = Object.values(address).some(
          (value) => value !== null && String(value).trim() !== '',
        );
        const control = this.form.controls.address.controls.address;
        control.setValidators(
          hasAddressValue
            ? [Validators.required, Validators.maxLength(5000)]
            : [Validators.maxLength(5000)],
        );
        control.updateValueAndValidity({ emitEvent: false });
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.adminId.set(id);
      this.configurePasswordValidators();
      if (id === null) {
        const vendorId = positiveIntegerQueryValue(
          this.route.snapshot.queryParamMap.get('vendorId'),
        );
        this.vendorLocked.set(this.route.snapshot.queryParamMap.get('lockVendor') === '1');
        if (vendorId) this.form.controls.vendor_id.setValue(vendorId);
        if (vendorId && this.vendorLocked()) {
          this.form.controls.vendor_id.disable({ emitEvent: false });
        }
      }
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.adminId();
    if (id === null) {
      this.status.set('ready');
      return;
    }
    this.status.set('loading');
    this.adminsApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          if (!admin) {
            this.status.set('not-found');
            return;
          }
          this.patchAdmin(admin);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    this.configurePasswordValidators();
    this.submitState.setFormError(null);
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue() as VendorAdminFormValue;
    const id = this.adminId();
    const request =
      id === null
        ? this.adminsApi.create(toVendorAdminCreatePayload(value), formWriteOptions())
        : this.adminsApi.update(id, toVendorAdminUpdatePayload(value), formWriteOptions());
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'vendorAdmins.form.created' : 'vendorAdmins.form.updated');
        void this.router.navigate(['/vendor-admins'], {
          queryParams: { vendorId: value.vendor_id },
        });
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      },
    });
  }

  controlError(
    controlName: Exclude<keyof typeof this.form.controls, 'address' | 'profile'>,
  ): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  addressError(controlName: keyof typeof this.form.controls.address.controls): string | null {
    return fieldError(this.form.controls.address.controls[controlName]);
  }

  profileError(controlName: keyof typeof this.form.controls.profile.controls): string | null {
    return fieldError(this.form.controls.profile.controls[controlName]);
  }

  backToList(): void {
    void this.router.navigate(['/vendor-admins'], {
      queryParams: { vendorId: this.form.getRawValue().vendor_id },
    });
  }

  private loadRoleOptions(vendorId: number | null): void {
    this.roleOptionsSubscription?.unsubscribe();
    this.roleOptionsSubscription = null;
    this.rolePage.set(undefined);
    if (!vendorId) {
      this.roleAvailability.set('needs-vendor');
      return;
    }
    this.roleAvailability.set('loading');
    this.roleOptionsSubscription = this.readRolePage(vendorId, { per_page: DEFAULT_PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.rolePage.set(page);
          this.roleAvailability.set(page?.items.length ? 'available' : 'empty');
        },
        error: () => this.roleAvailability.set('error'),
      });
  }

  private readRolePage(vendorId: number, query: Parameters<EntitySelectSource>[0]) {
    return this.rolesApi
      .listAll(vendorId, query)
      .pipe(
        map((page) =>
          page ? { ...page, items: vendorRoleOptions(page.items, this.i18n) } : undefined,
        ),
      );
  }

  private configurePasswordValidators(): void {
    const confirmation = this.form.controls.password_confirmation;
    if (this.isCreate()) {
      this.form.controls.password.setValidators(adminPasswordValidators('password_confirmation'));
      confirmation.setValidators(adminPasswordConfirmationValidators());
    } else {
      const changesPassword = Boolean(
        this.form.controls.password.value.trim() || confirmation.value.trim(),
      );
      this.form.controls.password.setValidators(
        changesPassword ? adminPasswordValidators('password_confirmation') : [],
      );
      confirmation.setValidators(changesPassword ? adminPasswordConfirmationValidators() : []);
    }
    this.form.controls.password.updateValueAndValidity({ emitEvent: false });
    confirmation.updateValueAndValidity({ emitEvent: false });
  }

  private patchAdmin(admin: VendorAdmin): void {
    this.selectedRole.set(admin.role?.name ? { id: admin.role.id, name: admin.role.name } : null);
    this.patching = true;
    this.form.reset({
      vendor_id: admin.vendor_id,
      role_id: admin.role_id,
      name: admin.name,
      phone: admin.phone ?? '',
      email: admin.email ?? '',
      password: '',
      password_confirmation: '',
      is_active: admin.is_active,
      is_owner: admin.is_owner,
      profile: {
        preferred_locale: admin.profile?.preferred_locale ?? '',
        bio: admin.profile?.bio ?? '',
        date_of_birth: admin.profile?.date_of_birth ?? '',
        gender: admin.profile?.gender ?? null,
        nationality: admin.profile?.nationality ?? '',
        national_id: admin.profile?.national_id ?? '',
      },
      address: {
        type: admin.address?.type ?? null,
        label: admin.address?.label ?? '',
        phone: admin.address?.phone ?? '',
        address: admin.address?.address ?? '',
        postal_code: admin.address?.postal_code ?? '',
        country_id: admin.address?.country_id ?? null,
        state_id: admin.address?.state_id ?? null,
        city_id: admin.address?.city_id ?? null,
      },
    });
    this.patching = false;
    this.configurePasswordValidators();
    this.form.markAsPristine();
  }
}
