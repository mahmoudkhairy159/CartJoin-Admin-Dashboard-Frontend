import { TenantLookup } from '@shared/utils/tenant-lookup';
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
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { FaqDetail } from '@domain/models/faq.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { translationField } from '@shared/utils/translations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { FaqCategoriesApiService } from '../../services/faq-categories-api.service';
import { FaqsApiService } from '../../services/faqs-api.service';
import { FaqFormValue, toFaqPayload } from './faq-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const QUESTION_MAX_LENGTH = 500;

@Component({
  selector: 'app-faq-form',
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
    MatSlideToggleModule,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './faq-form.component.html',
  styleUrl: './faq-form.component.scss',
})
export class FaqFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(FaqsApiService);
  private readonly categoriesApi = inject(FaqCategoriesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'faqs.form.createTitle' : 'faqs.form.editTitle',
  );
  readonly categoryEditable = computed(() => this.isCreateMode());
  private readonly tenantLookup = inject(TenantLookup);
  readonly existingTenantId = signal<number | null>(null);
  readonly existingTenantName = signal<string | null>(null);
  readonly existingTenantLabel = computed(() => {
    const id = this.existingTenantId();
    return this.existingTenantName() ?? (id ? (this.tenantLookup.nameFor(id) ?? `#${id}`) : null);
  });
  readonly existingCategoryLabel = signal<string | null>(null);

  readonly tenantSource = (query: { search?: string; per_page?: number }) =>
    this.tenantsApi.listDropdown(query.search);
  readonly categorySource = (query: { search?: string; per_page: number }) =>
    this.categoriesApi.dropdown({
      search: query.search,
      per_page: query.per_page,
      tenantId: this.form.controls.tenant_id.value ?? undefined,
    });

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null, Validators.required),
    faq_category_id: this.fb.control<number | null>(null),
    en: this.fb.group({
      question: this.fb.control('', [
        Validators.required,
        Validators.maxLength(QUESTION_MAX_LENGTH),
      ]),
      answer: this.fb.control('', Validators.required),
    }),
    ar: this.fb.group({
      question: this.fb.control('', [
        Validators.required,
        Validators.maxLength(QUESTION_MAX_LENGTH),
      ]),
      answer: this.fb.control('', Validators.required),
    }),
    sort_order: this.fb.control<number | null>(null),
    is_active: this.fb.control(true),
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('faqs.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('faqs.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'question',
      label: this.i18n.instant('faqs.form.fields.question'),
      required: true,
    },
    {
      controlName: 'answer',
      label: this.i18n.instant('faqs.form.fields.answer'),
      required: true,
      multiline: true,
      rows: 6,
    },
  ]);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });

    this.form.controls.tenant_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.isCreateMode()) {
          this.form.controls.faq_category_id.setValue(null);
        }
      });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      const tenantId = Number(this.route.snapshot.queryParamMap.get('tenantId'));
      this.form.reset({
        tenant_id: Number.isInteger(tenantId) && tenantId > 0 ? tenantId : null,
        faq_category_id: null,
        en: { question: '', answer: '' },
        ar: { question: '', answer: '' },
        sort_order: null,
        is_active: true,
      });
      this.existingTenantName.set(null);
      this.existingTenantId.set(null);
      this.existingCategoryLabel.set(null);
      this.form.markAsPristine();
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.patch(record);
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
    this.submitState.setFormError(null);

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const id = this.recordId();
    const payload = toFaqPayload(this.form.getRawValue() as FaqFormValue, {
      includeTenant: id === null,
      includeCategory: id === null,
    });
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'faqs.form.created' : 'faqs.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  backToList(): void {
    void this.router.navigate(['/faqs']);
  }

  controlError(path: 'sort_order'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  private patch(record: FaqDetail): void {
    this.form.reset({
      tenant_id: record.tenant_id,
      faq_category_id: record.faq_category_id,
      en: {
        question: translationField(record.translations, 'en', 'question'),
        answer: translationField(record.translations, 'en', 'answer'),
      },
      ar: {
        question: translationField(record.translations, 'ar', 'question'),
        answer: translationField(record.translations, 'ar', 'answer'),
      },
      sort_order: record.sort_order && record.sort_order > 0 ? record.sort_order : null,
      is_active: record.is_active === 1,
    });

    this.existingTenantId.set(record.tenant_id);
    this.existingTenantName.set(record.tenant_name ?? null);
    this.existingCategoryLabel.set(record.faq_category?.name ?? null);
    this.form.markAsPristine();
  }
}
