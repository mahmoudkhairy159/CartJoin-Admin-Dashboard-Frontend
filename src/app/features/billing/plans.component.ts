import { Component, ChangeDetectionStrategy, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { BillingCycle } from '@domain/enums/billing-cycle';
import { CommercialApiService, PlanDraft } from './commercial-api.service';
import { BillingPlan, FEATURE_AUDIENCES, FeatureAudience, PackageFeature } from './billing.models';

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
  ],
  templateUrl: './plans.component.html',
  styleUrl: './billing.component.scss',
})
export class PlansComponent {
  private readonly api = inject(CommercialApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly plans = signal<BillingPlan[]>([]);
  readonly plansLoading = signal(false);
  readonly plansError = signal(false);
  readonly error = signal(false);
  readonly busy = signal(false);
  readonly editing = signal(false);
  readonly featureAudiences = FEATURE_AUDIENCES;
  readonly catalog = signal<PackageFeature[] | null>(null);
  readonly catalogError = signal(false);
  readonly preview = signal<PublishPreview | null>(null);
  readonly publishErrors = signal<string[]>([]);
  readonly cycles = BillingCycle;
  draft: PlanDraft = this.empty();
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
      currency: 'EGP',
      cycle: BillingCycle.MONTHLY,
      trial: 14,
      grace: 7,
      maxProducts: 100,
      maxVendors: 0,
      maxStaff: 3,
      marketplace: false,
      isTest: true,
      featureKeys: [],
    };
  }
  load(): void {
    this.plansLoading.set(true);
    this.plansError.set(false);
    this.api
      .plans()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.plans.set(p ?? []);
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
    this.draft = plan
      ? {
          slug: plan.slug,
          version:
            Math.max(
              plan.version,
              ...this.plans()
                .filter(({ slug }) => slug === plan.slug)
                .map(({ version }) => version),
            ) + 1,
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
    const previous = this.plans().find(
      (plan) =>
        plan.slug === draft.slug &&
        plan.is_test === draft.isTest &&
        plan.is_active &&
        plan.is_published,
    );
    const previousKeys = previous?.feature_keys ?? [];
    const features = this.catalog() ?? [];
    this.publishErrors.set([]);
    this.preview.set({
      draft,
      previous,
      added: features.filter(({ key }) => featureKeys.includes(key) && !previousKeys.includes(key)),
      removed: features.filter(
        ({ key }) => previousKeys.includes(key) && !featureKeys.includes(key),
      ),
    });
  }
  save(): void {
    const reviewed = this.preview();
    if (this.busy() || !reviewed) return;
    this.busy.set(true);
    this.error.set(false);
    this.publishErrors.set([]);
    this.api
      .createPlan(reviewed.draft)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.editing.set(false);
          this.preview.set(null);
          this.load();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.publishErrors.set(
            Object.entries(error.errors ?? {})
              .filter(([key]) => key !== 'code')
              .flatMap(([, messages]) => messages),
          );
          if (this.publishErrors().length === 0) this.error.set(true);
        },
      });
  }
  retire(plan: BillingPlan): void {
    if (this.busy() || this.preview()) return;
    this.busy.set(true);
    this.api
      .retire(plan.id)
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
}
