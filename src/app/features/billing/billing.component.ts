import { Component, ChangeDetectionStrategy, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, forkJoin, Observable, of, Subscription } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { BillingApiService } from './billing-api.service';
import { BillingNoticesComponent } from './billing-notices.component';
import {
  BillingOverview,
  BillingPlan,
  BillingQuote,
  BillingInvoice,
  FEATURE_AUDIENCES,
  FeatureAudience,
  PackageFeatureAccess,
  SetupReadiness,
} from './billing.models';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
@Component({
  selector: 'app-billing',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatInputModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    TranslatePipe,
    HasPermissionDirective,
    LocalDateTimePipe,
    EntitySelectComponent,
    BillingNoticesComponent,
  ],
  templateUrl: './billing.component.html',
  styleUrl: './billing.component.scss',
})
export class BillingComponent {
  private readonly api = inject(BillingApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permission = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly i18n = inject(I18nService);
  readonly adminMode = true;
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantSource: EntitySelectSource = (q) => this.tenantsApi.listDropdown(q.search);
  tenantId: number | undefined;
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly saved = signal(false);
  readonly overview = signal<BillingOverview | null>(null);
  readonly plans = signal<BillingPlan[]>([]);
  readonly invoices = signal<BillingInvoice[]>([]);
  readonly readiness = signal<SetupReadiness | null>(null);
  readonly quote = signal<BillingQuote | null>(null);
  readonly invoicePage = signal(1);
  readonly lastPage = signal(1);
  readonly resources = ['products', 'vendors', 'staff'] as const;
  readonly featureAudiences = FEATURE_AUDIENCES;
  readonly voidTarget = signal<number | null>(null);
  voidReason = '';
  selectedPlan: number | null = null;
  private confirmKey = '';
  private overviewRequest?: Subscription;
  constructor() {}
  selectTenant(id: number | null): void {
    this.overviewRequest?.unsubscribe();
    this.loading.set(false);
    this.error.set(false);
    this.saved.set(false);
    this.tenantId = id ?? undefined;
    this.invoicePage.set(1);
    this.voidTarget.set(null);
    this.voidReason = '';
    this.quote.set(null);
    this.selectedPlan = null;
    this.overview.set(null);
    this.readiness.set(null);
    if (id) this.load();
  }
  load(): void {
    if (!this.tenantId) return;
    this.overviewRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    const canSeeReadiness = this.permission.has(
      this.session.admin()?.role,
      'merchant-applications.show',
    );
    this.overviewRequest = forkJoin({
      overview: this.api.overview(this.tenantId),
      plans: this.api.plans(),
      invoices: this.api.invoices(this.tenantId, this.invoicePage()),
      readiness: canSeeReadiness
        ? this.api.readiness(this.tenantId).pipe(catchError(() => of(null)))
        : of(null),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.overview.set(r.overview ?? null);
          this.plans.set((r.plans ?? []).filter((p) => p.is_active && p.is_published));
          this.invoices.set(r.invoices?.items ?? []);
          this.lastPage.set(r.invoices?.pagination.last_page ?? 1);
          this.readiness.set(r.readiness ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }
  featureDecisions(access: PackageFeatureAccess, audience: FeatureAudience) {
    return access.features.filter((item) => item.audience === audience);
  }
  planName(plan: BillingPlan): string {
    return plan.translations[this.i18n.language()]?.name ?? plan.name;
  }
  steps() {
    return Object.entries(this.readiness()?.steps ?? {}).map(([key, complete]) => ({
      key,
      complete,
    }));
  }
  limit(resource: 'products' | 'vendors' | 'staff'): number | null {
    return this.overview()?.subscription?.plan[`max_${resource}`] ?? null;
  }
  getQuote(): void {
    if (!this.selectedPlan) return;
    this.busy.set(true);
    this.error.set(false);
    this.saved.set(false);
    this.api
      .quote(this.selectedPlan, this.tenantId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (q) => {
          this.quote.set(q ?? null);
          this.confirmKey = crypto.randomUUID();
          this.busy.set(false);
        },
        error: () => {
          this.error.set(true);
          this.busy.set(false);
        },
      });
  }
  enroll(): void {
    if (this.selectedPlan) this.write(this.api.enroll(this.selectedPlan, this.tenantId));
  }
  confirmQuote(): void {
    const quote = this.quote();
    if (quote) this.write(this.api.confirm(quote.quote_id, this.confirmKey, this.tenantId));
  }
  testPay(invoice: BillingInvoice, succeeded: boolean): void {
    this.write(this.api.testPayment(invoice.id, succeeded, crypto.randomUUID(), this.tenantId));
  }
  reconcile(invoice: BillingInvoice): void {
    if (this.tenantId) this.write(this.api.reconcile(invoice.id, this.tenantId));
  }
  voidInvoice(): void {
    const id = this.voidTarget();
    if (id && this.tenantId && this.voidReason.trim().length >= 10) {
      this.write(this.api.voidInvoice(id, this.voidReason.trim(), this.tenantId));
    }
  }
  cancelChange(): void {
    this.write(this.api.cancelChange(this.tenantId));
  }
  cancel(): void {
    this.write(
      this.api.cancel(!this.overview()?.subscription?.cancel_at_period_end, this.tenantId),
    );
  }
  changePage(delta: number): void {
    this.invoicePage.update((v) => Math.max(1, Math.min(this.lastPage(), v + delta)));
    this.load();
  }
  private write(operation: Observable<unknown>): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(false);
    this.saved.set(false);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.saved.set(true);
        this.quote.set(null);
        this.voidTarget.set(null);
        this.voidReason = '';
        this.load();
      },
      error: () => {
        this.busy.set(false);
        this.error.set(true);
      },
    });
  }
}
