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
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslatePipe } from '@ngx-translate/core';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { CommercialApiService, PlanDraft } from './commercial-api.service';
import {
  BillingPage,
  BillingPlan,
  FEATURE_AUDIENCES,
  FeatureAudience,
  PackageFeature,
} from './billing.models';

interface PublishPreview {
  draft: PlanDraft;
  previous?: BillingPlan;
  added: PackageFeature[];
  removed: PackageFeature[];
}
@Component({
  selector: 'app-subscription-plans',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    TranslatePipe,
    HasPermissionDirective,
    PaginatorComponent,
    SkeletonComponent,
  ],
  templateUrl: './plans.component.html',
  styleUrls: ['./billing.component.scss', './plans.component.scss'],
})
export class PlansComponent {
  readonly formatMoney = formatMoney;
  private readonly api = inject(CommercialApiService);
  private readonly destroyRef = inject(DestroyRef);
  /** Shared confirm → mutate → toast pipeline (§15: destructive + consequential writes). */
  private readonly confirm = createConfirmAction();
  readonly planPage = signal<BillingPage<BillingPlan> | null>(null);
  readonly plans = computed(() => this.planPage()?.items ?? []);
  readonly plansLoading = signal(false);
  readonly plansError = signal(false);
  readonly error = signal(false);
  readonly busy = signal(false);
  readonly editing = signal(false);
  readonly draftTarget = signal<BillingPlan | null>(null);
  readonly featureAudiences = FEATURE_AUDIENCES;
  readonly catalog = signal<PackageFeature[] | null>(null);
  readonly catalogError = signal(false);
  readonly preview = signal<PublishPreview | null>(null);
  readonly publishErrors = signal<string[]>([]);
  readonly cycles = BillingCycle;
  draft: PlanDraft = this.empty();
  readonly packSaved = signal(false);
  pack = {
    slug: '',
    version: 1,
    resource: 'staff',
    units: 1,
    billing_cycle: 1,
    currency_code: 'EGP',
    price: '',
    is_published: false,
  };
  constructor() {
    this.load();
    this.loadFeatures();
  }
  private empty(): PlanDraft {
    return {
      slug: '',
      version: 1,
      nameEn: '',
      nameAr: '',
      descriptionEn: '',
      descriptionAr: '',
      price: '100.00',
      // No platform default-currency endpoint exists on admin-api (the
      // Currency module exposes no default lookup; `findDefault` is an
      // internal config-driven service), so the operator must CHOOSE the
      // code — the form's required/minlength/maxlength validators enforce
      // it and a hardcoded default would silently price in the wrong
      // currency.
      currency: '',
      cycle: BillingCycle.MONTHLY,
      trial: 14,
      grace: 7,
      maxProducts: 100,
      maxVendors: 0,
      maxStaff: 3,
      maxBranches: null,
      maxOrders: null,
      marketplace: false,
      isTest: true,
      featureKeys: [],
    };
  }
  createCapacityPack(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.packSaved.set(false);
    this.error.set(false);
    this.api
      .createCapacityPack(this.pack)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.packSaved.set(true);
        },
        error: () => {
          this.busy.set(false);
          this.error.set(true);
        },
      });
  }

  load(
    page = this.planPage()?.pagination.current_page ?? 1,
    perPage = this.planPage()?.pagination.per_page ?? 20,
  ): void {
    this.plansLoading.set(true);
    this.plansError.set(false);
    this.api
      .plans({ page, per_page: perPage })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.planPage.set(p ?? null);
          this.plansLoading.set(false);
        },
        error: () => {
          this.plansError.set(true);
          this.plansLoading.set(false);
        },
      });
  }

  loadFeatures(): void {
    this.catalogError.set(false);
    this.api
      .features()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (features) => this.catalog.set(features ?? []),
        error: () => this.catalogError.set(true),
      });
  }

  featuresFor(audience: FeatureAudience, selectedKeys?: string[]): PackageFeature[] {
    return (this.catalog() ?? []).filter(
      ({ key, audience: owner }) =>
        owner === audience && (selectedKeys === undefined || selectedKeys.includes(key)),
    );
  }

  toggleFeature(key: string, selected: boolean): void {
    const keys = this.draft.featureKeys ?? [];
    this.draft.featureKeys = selected ? [...keys, key] : keys.filter((item) => item !== key);
  }

  newVersion(plan?: BillingPlan): void {
    if (this.busy()) return;
    if (!plan) {
      this.editDraft();
      return;
    }
    this.busy.set(true);
    this.api
      .plans({ slug: plan.slug, per_page: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.editDraft(plan, Math.max(plan.version, result?.items[0]?.version ?? 0));
        },
        error: () => {
          this.busy.set(false);
          this.error.set(true);
        },
      });
  }

  openExistingDraft(plan: BillingPlan): void {
    this.editDraft(plan, plan.version - 1);
    this.draftTarget.set(plan);
  }

  private editDraft(plan?: BillingPlan, lastVersion = 0): void {
    this.draftTarget.set(null);
    this.draft = plan
      ? {
          slug: plan.slug,
          family: plan.package_key ?? undefined,
          version: lastVersion + 1,
          nameEn: plan.translations['en']?.name ?? plan.name,
          nameAr: plan.translations['ar']?.name ?? plan.name,
          descriptionEn: plan.translations['en']?.description ?? '',
          descriptionAr: plan.translations['ar']?.description ?? '',
          price: plan.price,
          currency: plan.currency_code,
          cycle: plan.billing_cycle,
          trial: plan.trial_days,
          grace: plan.grace_days,
          maxProducts: plan.max_products,
          maxVendors: plan.max_vendors,
          maxStaff: plan.max_staff,
          maxBranches: plan.max_branches ?? null,
          maxOrders: plan.max_orders ?? null,
          marketplace: plan.marketplace_enabled,
          isTest: plan.is_test ?? true,
          featureKeys: [...(plan.feature_keys ?? [])],
        }
      : this.empty();
    this.error.set(false);
    this.publishErrors.set([]);
    this.preview.set(null);
    this.editing.set(true);
  }
  reviewPublication(): void {
    if (this.busy() || this.plansLoading() || this.plansError() || this.catalog() === null) return;
    const vendorKeys = new Set(this.featuresFor('vendor').map(({ key }) => key));
    const featureKeys = (this.draft.featureKeys ?? []).filter(
      (key) => this.draft.marketplace || !vendorKeys.has(key),
    );
    const draft = {
      ...this.draft,
      currency: this.draft.currency.toUpperCase(),
      maxVendors: this.draft.marketplace ? this.draft.maxVendors : 0,
      featureKeys,
    };
    this.busy.set(true);
    this.api
      .plans({
        slug: draft.slug,
        is_test: draft.isTest,
        is_active: true,
        is_published: true,
        per_page: 1,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          const previous = result?.items[0];
          const previousKeys = previous?.feature_keys ?? [];
          const features = this.catalog() ?? [];
          this.publishErrors.set([]);
          this.preview.set({
            draft,
            previous,
            added: features.filter(
              ({ key }) => featureKeys.includes(key) && !previousKeys.includes(key),
            ),
            removed: features.filter(
              ({ key }) => previousKeys.includes(key) && !featureKeys.includes(key),
            ),
          });
        },
        error: () => {
          this.busy.set(false);
          this.error.set(true);
        },
      });
  }
  saveDraft(): void {
    const review = this.preview();
    if (!review || this.busy()) return;
    this.busy.set(true);
    const target = this.draftTarget();
    const save = target?.draft_revision
      ? this.api.editDraft(target.id, target.draft_revision, review.draft)
      : this.api.createPlan(review.draft, false);
    save.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.preview.set(null);
        this.editing.set(false);
        this.load();
      },
      error: () => {
        this.busy.set(false);
        this.error.set(true);
      },
    });
  }

  publishDraft(plan: BillingPlan): void {
    if (!plan.draft_revision || this.busy()) return;
    this.busy.set(true);
    this.api
      .publishDraft(plan.id, plan.draft_revision)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.load();
        },
        error: () => {
          this.busy.set(false);
          this.error.set(true);
        },
      });
  }

  save(): void {
    const reviewed = this.preview();
    if (this.busy() || !reviewed) return;
    // Every attempt starts from a clean error state, exactly like the
    // pre-dialog flow did — a retry must never inherit the last refusal.
    this.error.set(false);
    this.publishErrors.set([]);
    this.confirm.run(
      {
        title: 'billingOps.publishConfirmTitle',
        // Saving a version PUBLISHES it immediately (`is_published: 1,
        // is_active: 1` — CommercialApiService): the dialog must say so before
        // the write, per mode. There is no way to stage a draft on this guard.
        body: reviewed.draft.isTest
          ? 'billingOps.publishConfirmTestBody'
          : 'billingOps.publishConfirmBody',
        bodyParams: { slug: reviewed.draft.slug, version: reviewed.draft.version },
        confirmLabel: reviewed.draft.isTest
          ? 'billingOps.publishTest'
          : 'billingOps.publishCommercial',
      },
      // `busy` gates the template's disabled buttons: without it a double
      // click while the first write is in flight could publish twice.
      () => {
        this.busy.set(true);
        return this.api.createPlan(reviewed.draft);
      },
      {
        success: 'billingOps.publishSuccess',
        onSuccess: () => {
          this.busy.set(false);
          this.editing.set(false);
          this.preview.set(null);
          this.load();
        },
        onError: (error: ApiError) => {
          this.busy.set(false);
          // Field-level 422 detail stays on the review screen — the same
          // mapping the pre-dialog flow had, never a swallowed generic flag.
          this.publishErrors.set(
            Object.entries(error.errors ?? {})
              .filter(([key]) => key !== 'code')
              .flatMap(([, messages]) => messages),
          );
          if (this.publishErrors().length === 0) this.error.set(true);
          return true;
        },
      },
    );
  }
  retire(plan: BillingPlan): void {
    if (this.busy() || this.preview()) return;
    this.error.set(false);
    this.confirm.run(
      {
        title: 'billingOps.retireConfirmTitle',
        // Retiring has no undo on this surface — no un-retire route exists —
        // so the dialog is destructive-styled and names the exact version.
        body: 'billingOps.retireConfirmBody',
        bodyParams: { name: plan.name, version: plan.version },
        confirmLabel: 'billingOps.retire',
        destructive: true,
      },
      // Same `busy` gate as save(): the confirm dialog alone cannot stop a
      // second click while the first retire write is still in flight.
      () => {
        this.busy.set(true);
        return this.api.retire(plan.id);
      },
      {
        success: 'billingOps.retireSuccess',
        onSuccess: () => {
          this.busy.set(false);
          this.load();
        },
        onError: () => {
          this.busy.set(false);
          this.error.set(true);
          return true;
        },
      },
    );
  }
}
