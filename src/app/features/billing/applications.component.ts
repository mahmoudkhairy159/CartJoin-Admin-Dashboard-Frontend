import { Component, ChangeDetectionStrategy, DestroyRef, inject, signal } from '@angular/core';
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
  readonly busy = signal(false);
  readonly selected = signal<MerchantApplication | null>(null);
  readonly page = signal(1);
  readonly lastPage = signal(1);
  planId: number | null = null;
  notes = '';
  constructor() {
    this.load();
    this.api
      .plans()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.plans.set((p ?? []).filter((v) => v.is_active && v.is_published)),
        error: () => this.error.set(true),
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
    this.selected.set(application);
    this.planId = application.plan_id;
    this.notes = '';
    this.error.set(false);
  }
  review(approve: boolean): void {
    const application = this.selected();
    if (!application || this.busy() || this.notes.trim().length < 10 || (approve && !this.planId))
      return;
    this.busy.set(true);
    this.error.set(false);
    const operation = approve
      ? this.api.approve(application.id, this.planId!, this.notes)
      : this.api.reject(application.id, this.notes);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.selected.set(r ?? null);
        this.load();
      },
      error: () => {
        this.busy.set(false);
        this.error.set(true);
      },
    });
  }
  changePage(delta: number): void {
    this.page.update((v) => Math.max(1, Math.min(this.lastPage(), v + delta)));
    this.load();
  }
}
