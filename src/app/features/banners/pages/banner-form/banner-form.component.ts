import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Banner, BannerPayload } from '@domain/models/banner.model';
import { BannerPlacement, BannerPlacementValues } from '@domain/enums/banner-placement';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { BannersApiService } from '../../services/banners-api.service';
import { bannerPlacementLabels } from '../banner-list-view';

@Component({
  selector: 'app-banner-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatSlideToggleModule, EntitySelectComponent, ErrorStateComponent, LoadingBlockComponent, NotFoundStateComponent],
  templateUrl: './banner-form.component.html',
  styleUrl: './banner-form.component.scss',
})
export class BannerFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(BannersApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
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
  readonly titleKey = computed(() => this.isCreateMode() ? 'banners.form.createTitle' : 'banners.form.editTitle');
  readonly placementOptions = translatedComputed(() => BannerPlacementValues.map((value) => ({ value, label: bannerPlacementLabels(this.i18n)[value] })));
  readonly tenantSource = (query: { search?: string }) => this.tenantsApi.listDropdown(query.search);

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null),
    en: this.fb.group({ title: this.text(true), subtitle: this.text(false), description: this.fb.control('') }),
    ar: this.fb.group({ title: this.text(true), subtitle: this.text(false), description: this.fb.control('') }),
    link_url: this.fb.control(''),
    link_target: this.fb.control<'_self' | '_blank' | '_parent' | '_top'>('_self'),
    placement: this.fb.control<BannerPlacement>(BannerPlacement.HOMEPAGE_HERO, [Validators.required]),
    sort_order: this.fb.control<number | null>(1, [Validators.min(1)]),
    is_active: this.fb.control(true),
    starts_at: this.fb.control(''),
    ends_at: this.fb.control(''),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean { return this.form.dirty && !this.busy(); }
  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.form.reset({ tenant_id: routeTenantId(this.route), link_target: '_self', placement: BannerPlacement.HOMEPAGE_HERO, sort_order: 1, is_active: true, en: { title: '', subtitle: '', description: '' }, ar: { title: '', subtitle: '', description: '' }, starts_at: '', ends_at: '' });
      this.status.set('ready');
      return;
    }
    this.status.set('loading');
    this.api.show(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (record) => { if (!record) { this.status.set('not-found'); return; } this.patch(record); this.status.set('ready'); },
      error: (error: ApiError) => { if (error.statusCode === 404) { this.status.set('not-found'); return; } this.loadError.set(error.message || 'errors.generic'); this.status.set('error'); },
    });
  }
  submit(): void {
    this.submitState.setFormError(null);
    if (!this.submitState.begin(this.form)) { focusFirstInvalidControl(this.form, this.host.nativeElement); return; }
    const id = this.recordId();
    const payload = this.payload();
    const request = id === null ? this.api.createRecord(payload, formWriteOptions()) : this.api.updateRecord(id, payload, formWriteOptions());
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.submitState.finish(); this.form.markAsPristine(); this.backToList(); },
      error: (error: ApiError) => { if (error.statusCode === 404) { this.status.set('not-found'); this.submitState.finish(); return; } this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }); },
    });
  }
  controlError(path: string): string | null { const c = this.form.get(path); return c ? fieldError(c) : null; }
  backToList(): void { void this.router.navigate(['/banners']); }
  private payload(): BannerPayload {
    const v = this.form.getRawValue();
    return { tenant_id: v.tenant_id ?? undefined, en: cleanLocale(v.en), ar: cleanLocale(v.ar), link_url: emptyToNull(v.link_url), link_target: v.link_target, placement: v.placement, sort_order: v.sort_order, is_active: v.is_active ? 1 : 0, starts_at: localToIso(v.starts_at), ends_at: localToIso(v.ends_at) };
  }
  private patch(record: Banner): void {
    this.form.reset({ tenant_id: record.tenant_id, en: bannerLocale(record, 'en'), ar: bannerLocale(record, 'ar'), link_url: record.link_url ?? '', link_target: record.link_target ?? '_self', placement: record.placement, sort_order: record.sort_order, is_active: !!record.is_active, starts_at: isoToLocal(record.starts_at), ends_at: isoToLocal(record.ends_at) });
    this.form.controls.tenant_id.disable();
    this.form.markAsPristine();
  }
  private text(required: boolean) { return this.fb.control('', required ? [Validators.required, Validators.maxLength(255)] : [Validators.maxLength(255)]); }
}
function routeTenantId(route: ActivatedRoute): number | null { const raw = route.snapshot.queryParamMap.get('tenantId'); return raw ? Number(raw) : null; }
function emptyToNull(value: string | null): string | null { const clean = String(value ?? '').trim(); return clean === '' ? null : clean; }
function localToIso(value: string | null): string | null { return value ? new Date(value).toISOString() : null; }
function isoToLocal(value: string | null): string { return value ? new Date(value).toISOString().slice(0, 16) : ''; }
function cleanLocale(value: { title: string; subtitle: string; description: string }) { return { title: value.title.trim(), subtitle: emptyToNull(value.subtitle), description: emptyToNull(value.description) }; }
function bannerLocale(record: Banner, locale: 'en' | 'ar') { const tx = record.translations?.find((item) => item.locale === locale); return { title: tx?.title ?? '', subtitle: tx?.subtitle ?? '', description: tx?.description ?? '' }; }
