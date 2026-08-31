import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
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
import { FlashSale, FlashSalePayload } from '@domain/models/flash-sale.model';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
@Component({ selector: 'app-flash-sale-form', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, imports: [ReactiveFormsModule, TranslatePipe, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, ErrorStateComponent, LoadingBlockComponent, NotFoundStateComponent], templateUrl: './flash-sale-form.component.html', styleUrl: './flash-sale-form.component.scss' })
export class FlashSaleFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder); private readonly api = inject(FlashSalesApiService); private readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly destroyRef = inject(DestroyRef); private readonly host = inject(ElementRef<HTMLElement>); private readonly submitState = createAsyncFormSubmit();
  readonly status = signal<PageStatus>('loading'); readonly loadError = signal('errors.generic'); readonly recordId = signal<number | null>(null); readonly busy = this.submitState.busy; readonly formError = this.submitState.formError; readonly titleKey = computed(() => 'flashSales.form.editTitle');
  readonly form = this.fb.group({ en: this.fb.group({ name: this.fb.control('', [Validators.required, Validators.maxLength(255)]), slug: this.fb.control('', [Validators.maxLength(255)]), description: this.fb.control('') }), ar: this.fb.group({ name: this.fb.control('', [Validators.required, Validators.maxLength(255)]), slug: this.fb.control('', [Validators.maxLength(255)]), description: this.fb.control('') }), starts_at: this.fb.control(''), ends_at: this.fb.control('') });
  constructor() { this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => { this.recordId.set(numericRouteId(params.get('id'))); this.reload(); }); }
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.busy(); }
  reload(): void { const id = this.recordId(); if (id === null) { this.status.set('not-found'); return; } this.status.set('loading'); this.api.show(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (record) => { if (!record) { this.status.set('not-found'); return; } this.patch(record); this.status.set('ready'); }, error: (error: ApiError) => { if (error.statusCode === 404) { this.status.set('not-found'); return; } this.loadError.set(error.message || 'errors.generic'); this.status.set('error'); } }); }
  submit(): void { this.submitState.setFormError(null); if (!this.submitState.begin(this.form)) { focusFirstInvalidControl(this.form, this.host.nativeElement); return; } const id = this.recordId(); if (id === null) return; this.api.updateRecord(id, this.payload(), formWriteOptions()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => { this.submitState.finish(); this.form.markAsPristine(); this.backToList(); }, error: (error: ApiError) => { if (error.statusCode === 404) { this.status.set('not-found'); this.submitState.finish(); return; } this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }); } }); }
  controlError(path: string): string | null { const c = this.form.get(path); return c ? fieldError(c) : null; }
  backToList(): void { void this.router.navigate(['/flash-sales']); }
  private patch(record: FlashSale): void { const base = { name: record.name ?? '', slug: record.slug ?? '', description: record.description ?? '' }; this.form.reset({ en: base, ar: base, starts_at: isoToLocal(record.starts_at), ends_at: isoToLocal(record.ends_at) }); this.form.markAsPristine(); }
  private payload(): FlashSalePayload { const v = this.form.getRawValue(); return { name: { en: v.en.name.trim(), ar: v.ar.name.trim() }, slug: { en: emptyToNull(v.en.slug), ar: emptyToNull(v.ar.slug) }, description: { en: emptyToNull(v.en.description), ar: emptyToNull(v.ar.description) }, starts_at: localToIso(v.starts_at), ends_at: localToIso(v.ends_at) }; }
}
function emptyToNull(value: string | null): string | null { const clean = String(value ?? '').trim(); return clean === '' ? null : clean; }
function localToIso(value: string | null): string | null { return value ? new Date(value).toISOString() : null; }
function isoToLocal(value: string | null): string { return value ? new Date(value).toISOString().slice(0, 16) : ''; }
