import { formatMoney } from '@shared/utils/money-format';
import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { forkJoin, map, Subscription } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { ApplicationStatus } from '@domain/enums/application-status';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { CommerceMode } from '@domain/enums/commerce-mode';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import {
  ApplicationDocument,
  CommercialApiService,
  MerchantApplication,
} from './commercial-api.service';
import { BillingPage, BillingPlan, billingPlanOptions } from './billing.models';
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
    EntitySelectComponent,
    PaginatorComponent,
    SkeletonComponent,
    TranslatePipe,
    HasPermissionDirective,
  ],
  templateUrl: './applications.component.html',
  styleUrl: './billing.component.scss',
})
export class ApplicationsComponent {
  private readonly api = inject(CommercialApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translate = inject(TranslateService);
  private catalogRequest?: Subscription;
  private listRequest?: Subscription;
  readonly applicationsPage = signal<BillingPage<MerchantApplication> | null>(null);
  readonly applications = computed(() => this.applicationsPage()?.items ?? []);
  readonly loading = signal(false);
  readonly plans = signal<BillingPlan[]>([]);
  readonly error = signal(false);
  readonly catalogLoading = signal(false);
  readonly catalogError = signal(false);
  duplicateOverride = '';
  documentType = '';
  readonly history = signal<
    {
      revision: number;
      status: number;
      actor_id: number | null;
      notes: string | null;
      created_at: string;
    }[]
  >([]);
  readonly documents = signal<ApplicationDocument[]>([]);
  readonly reviewErrors = signal<string[]>([]);
  readonly busy = signal(false);
  readonly selected = signal<MerchantApplication | null>(null);
  readonly statuses = ApplicationStatus;
  readonly modes = CommerceMode;
  readonly planSource: EntitySelectSource = (query) =>
    this.api
      .applicationOffers({
        ...query,
        acquirable: true,
        marketplace_enabled:
          this.selected()?.requested_mode === CommerceMode.STORE ? undefined : true,
      })
      .pipe(map((page) => billingPlanOptions(page, (plan) => this.planLabel(plan))));
  planId: number | null = null;
  notes = '';
  constructor() {
    this.load();
  }
  loadPlans(preselect = false): void {
    this.catalogRequest?.unsubscribe();
    const application = this.selected();
    const requested = application ? this.requestedPlanId(application) : null;
    const ids = [...new Set([requested, application?.plan_id ?? null])].filter(
      (id): id is number => id !== null,
    );
    this.catalogLoading.set(ids.length > 0);
    this.catalogError.set(false);
    this.plans.set([]);
    if (!ids.length) return;
    this.catalogRequest = forkJoin(ids.map((id) => this.api.applicationOffers({ id, per_page: 1 })))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pages) => {
          this.plans.set(pages.flatMap((page) => page?.items ?? []));
          this.catalogLoading.set(false);
          this.planId = preselect && this.requestIsEligible(requested) ? requested : null;
        },
        error: () => {
          this.catalogError.set(true);
          this.catalogLoading.set(false);
        },
      });
  }
  load(
    page = this.applicationsPage()?.pagination.current_page ?? 1,
    perPage = this.applicationsPage()?.pagination.per_page,
  ): void {
    this.listRequest?.unsubscribe();
    this.error.set(false);
    this.loading.set(true);
    this.listRequest = this.api
      .applications(page, perPage)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.applicationsPage.set(result ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }
  select(application: MerchantApplication): void {
    if (this.busy()) return;
    this.selected.set(application);
    this.documents.set([]);
    this.history.set([]);
    this.planId = null;
    this.notes = '';
    this.error.set(false);
    this.duplicateOverride = '';
    this.reviewErrors.set([]);
    this.loadPlans(true);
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
    const application = this.selected();
    const plan = this.findPlan(id);
    return !!application && !!plan && this.isEligible(application, plan);
  }
  selectedPlanOption(): (DropdownOption & { plan: BillingPlan }) | null {
    const plan = this.findPlan(this.planId);
    return plan ? { id: plan.id, name: this.planLabel(plan), plan } : null;
  }
  selectPlanOption(option: DropdownOption | null): void {
    const plan = option && 'plan' in option ? (option.plan as BillingPlan) : null;
    if (plan && !this.findPlan(plan.id)) this.plans.update((plans) => [...plans, plan]);
    this.planId = plan?.id ?? null;
  }
  canApprove(): boolean {
    return !this.catalogLoading() && !this.catalogError() && this.requestIsEligible(this.planId);
  }
  loadHistory(): void {
    const application = this.selected();
    if (!application) return;
    this.api
      .reviewHistory(application.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (events) => {
          if (this.selected()?.id === application.id) this.history.set(events ?? []);
        },
        error: () => this.error.set(true),
      });
  }

  claim(): void {
    const application = this.selected();
    if (!application?.revision || this.busy()) return;
    this.busy.set(true);
    this.api
      .claim(application.id, application.revision)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.selected.set(updated ?? null);
          this.busy.set(false);
          this.load();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.reviewErrors.set([error.message]);
        },
      });
  }

  documentAction(action: 'list' | 'request' | 'verify', reference?: string): void {
    const application = this.selected();
    if (!application || this.busy()) return;
    if (action === 'request' && !this.documentType.trim()) return;
    if (action === 'verify' && !reference) return;
    const operation =
      action === 'list'
        ? this.api.documents(application.id)
        : action === 'request'
          ? this.api.requestDocument(application.id, this.documentType.trim())
          : this.api.verifyDocument(application.id, reference!);
    this.busy.set(true);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (documents) => {
        if (this.selected()?.id === application.id) this.documents.set(documents ?? []);
        this.busy.set(false);
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.reviewErrors.set([error.message]);
      },
    });
  }

  downloadDocument(reference: string): void {
    const application = this.selected();
    if (!application) return;
    this.api
      .downloadDocument(application.id, reference)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = 'merchant-document';
          link.click();
          URL.revokeObjectURL(link.href);
        },
        error: () => this.error.set(true),
      });
  }

  requestChanges(linkDuplicate = false): void {
    const application = this.selected();
    if (!application?.revision || this.busy() || this.notes.trim().length < 10) return;
    this.busy.set(true);
    this.reviewErrors.set([]);
    const operation = linkDuplicate
      ? this.api.linkDuplicate(application.id, application.revision, this.notes.trim())
      : this.api.requestChanges(application.id, application.revision, this.notes.trim());
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.selected.set(updated ?? null);
        this.busy.set(false);
        this.load();
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.reviewErrors.set([error.message]);
      },
    });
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
        ? this.api.approve(
            application.id,
            planId,
            notes,
            application.revision,
            this.duplicateOverride.trim(),
          )
        : this.api.reject(application.id, notes);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.selected.set(r ?? null);
        this.planId = null;
        this.loadPlans();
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
  private planLabel(plan: BillingPlan): string {
    const cycle = this.translate.instant(
      plan.billing_cycle === BillingCycle.ANNUAL ? 'billingOps.annual' : 'billingOps.monthly',
    );
    return `${plan.name} · v${plan.version} · ${formatMoney(plan.price)} ${plan.currency_code} · ${cycle}`;
  }
  private isEligible(application: MerchantApplication, plan: BillingPlan): boolean {
    return (
      (plan.is_acquirable ?? (plan.is_active && plan.is_published && !plan.is_test)) &&
      (application.requested_mode === CommerceMode.STORE || plan.marketplace_enabled)
    );
  }
}
