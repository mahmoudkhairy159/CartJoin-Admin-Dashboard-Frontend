import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { ApplicationStatus } from '@domain/enums/application-status';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { CommerceMode } from '@domain/enums/commerce-mode';
import { CommercialApiService, MerchantApplication } from './commercial-api.service';
import { BillingPlan } from './billing.models';
@Component({
  selector: 'app-merchant-applications',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    HasPermissionDirective,
  ],
  templateUrl: './applications.component.html',
  styleUrl: './billing.component.scss',
})
export class ApplicationsComponent {
  private readonly api = inject(CommercialApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly applications = signal<MerchantApplication[]>([]);
  readonly plans = signal<BillingPlan[]>([]);
  readonly error = signal(false);
  readonly catalogLoading = signal(false);
  readonly catalogError = signal(false);
  readonly reviewErrors = signal<string[]>([]);
  readonly busy = signal(false);
  readonly selected = signal<MerchantApplication | null>(null);
  readonly statuses = ApplicationStatus;
  readonly modes = CommerceMode;
  readonly cycles = BillingCycle;
  readonly eligiblePlans = computed(() => {
    const application = this.selected();
    return application ? this.plans().filter((plan) => this.isEligible(application, plan)) : [];
  });
  readonly page = signal(1);
  readonly lastPage = signal(1);
  planId: number | null = null;
  notes = '';
  constructor() {
    this.load();
    this.loadPlans();
  }
  loadPlans(): void {
    if (this.catalogLoading()) return;
    this.catalogLoading.set(true);
    this.catalogError.set(false);
    this.api
      .plans()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.plans.set(p ?? []);
          this.catalogLoading.set(false);
          if (!this.eligiblePlans().some((plan) => plan.id === this.planId)) this.planId = null;
        },
        error: () => {
          this.catalogError.set(true);
          this.catalogLoading.set(false);
        },
      });
  }
  load(): void {
    this.api
      .applications(this.page())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.applications.set(p?.items ?? []);
          this.lastPage.set(p?.pagination.last_page ?? 1);
        },
        error: () => this.error.set(true),
      });
  }
  select(application: MerchantApplication): void {
    if (this.busy()) return;
    this.selected.set(application);
    const requestedId = this.requestedPlanId(application);
    this.planId = this.eligiblePlans().some((plan) => plan.id === requestedId) ? requestedId : null;
    this.notes = '';
    this.error.set(false);
    this.reviewErrors.set([]);
  }
  requestedPlanId(application: MerchantApplication): number | null {
    if (application.requested_offer !== undefined) {
      return application.requested_offer?.plan_id ?? null;
    }
    return application.status === ApplicationStatus.SUBMITTED ||
      application.status === ApplicationStatus.UNDER_REVIEW ||
      application.status === ApplicationStatus.REJECTED
      ? application.plan_id
      : null;
  }
  canReview(application: MerchantApplication): boolean {
    return (
      application.status === ApplicationStatus.SUBMITTED ||
      application.status === ApplicationStatus.UNDER_REVIEW ||
      application.status === ApplicationStatus.APPROVED
    );
  }
  findPlan(id: number | null): BillingPlan | undefined {
    return this.plans().find((plan) => plan.id === id);
  }
  requestIsEligible(id: number | null): boolean {
    return this.eligiblePlans().some((plan) => plan.id === id);
  }
  canApprove(): boolean {
    return !this.catalogLoading() && !this.catalogError() && this.requestIsEligible(this.planId);
  }
  review(approve: boolean): void {
    const application = this.selected();
    const planId = this.planId;
    const notes = this.notes.trim();
    if (
      !application ||
      !this.canReview(application) ||
      this.busy() ||
      notes.length < 10 ||
      notes.length > 2000 ||
      (approve && (planId === null || !this.canApprove()))
    )
      return;
    this.busy.set(true);
    this.error.set(false);
    this.reviewErrors.set([]);
    const operation =
      approve && planId !== null
        ? this.api.approve(application.id, planId, notes)
        : this.api.reject(application.id, notes);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.selected.set(r ?? null);
        this.load();
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        const { code, ...fields } = error.errors ?? {};
        const messages = Object.values(fields).flat();
        this.reviewErrors.set(messages);
        if (messages.length === 0) this.error.set(true);
        if (
          approve &&
          (code?.includes('offer_unavailable') || fields['plan_id'] || error.statusCode === 404)
        ) {
          this.planId = null;
          this.loadPlans();
        }
      },
    });
  }
  changePage(delta: number): void {
    this.page.update((v) => Math.max(1, Math.min(this.lastPage(), v + delta)));
    this.load();
  }
  private isEligible(application: MerchantApplication, plan: BillingPlan): boolean {
    return (
      (plan.is_acquirable ?? (plan.is_active && plan.is_published && !plan.is_test)) &&
      (application.requested_mode === CommerceMode.STORE || plan.marketplace_enabled)
    );
  }
}
