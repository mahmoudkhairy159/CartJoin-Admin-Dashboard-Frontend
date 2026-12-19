import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import {
  duplicateCustomerInventoryFields,
  DuplicateCustomerCase,
} from '../models/customer-operations.model';
import { UsersApiService } from '../services/users-api.service';

@Component({
  selector: 'app-duplicate-customers',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card p-3">
      <h1>{{ 'users.duplicates.title' | translate }}</h1>
      <p>{{ 'users.duplicates.description' | translate }}</p>
      <a routerLink="..">{{ 'users.list.title' | translate }}</a>
      <form [formGroup]="form" class="d-grid gap-3 my-3" (ngSubmit)="preview()">
        <label>
          {{ 'users.duplicates.first' | translate }}
          <input class="form-control" type="number" min="1" formControlName="first" />
        </label>
        <label>
          {{ 'users.duplicates.second' | translate }}
          <input class="form-control" type="number" min="1" formControlName="second" />
        </label>
        <button type="submit" class="btn btn-primary" [disabled]="busy() || form.invalid">
          {{ 'users.duplicates.preview' | translate }}
        </button>
      </form>
      @if (errorKey(); as message) {
        <p role="alert">{{ message | translate }}</p>
      }
      @if (result(); as review) {
        <h2>{{ 'users.duplicates.caseNumber' | translate: { id: review.id } }}</h2>
        @if (review.financial_review_required) {
          <p role="status">{{ 'users.duplicates.financialReview' | translate }}</p>
        }
        <p>
          {{
            'users.duplicates.overlappingReviews' | translate: { count: review.overlapping_reviews }
          }}
        </p>
        <table class="table">
          <thead>
            <tr>
              <th scope="col">{{ 'users.duplicates.records' | translate }}</th>
              @for (account of review.accounts; track account.customer_id) {
                <th scope="col">#{{ account.customer_id }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (field of fields; track field) {
              <tr>
                <th scope="row">{{ 'users.duplicates.fields.' + field | translate }}</th>
                @for (account of review.accounts; track account.customer_id) {
                  <td>{{ account[field] }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
        @if (review.resolved_at) {
          <p role="status">{{ 'users.duplicates.resolved' | translate }}</p>
        } @else if (canResolve(review)) {
          <div *appHasPermission="'users.merge'">
            @if (confirming()) {
              <p>
                {{
                  'users.duplicates.resolveConfirm'
                    | translate: { id: review.surviving_customer_id }
                }}
              </p>
              <button
                type="button"
                class="btn btn-secondary"
                [disabled]="busy()"
                (click)="confirming.set(false)"
              >
                {{ 'actions.cancel' | translate }}
              </button>
              <button
                type="button"
                class="btn btn-danger"
                [disabled]="busy()"
                (click)="resolve(review)"
              >
                {{ 'users.duplicates.resolve' | translate }}
              </button>
            } @else {
              <button
                type="button"
                class="btn btn-danger"
                [disabled]="busy()"
                (click)="confirming.set(true)"
              >
                {{ 'users.duplicates.resolve' | translate }}
              </button>
            }
          </div>
        } @else {
          <p>{{ 'users.duplicates.awaitingResolution' | translate }}</p>
        }
      }
    </section>
  `,
})
export class DuplicateCustomersComponent {
  private readonly api = inject(UsersApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  readonly fields = duplicateCustomerInventoryFields;
  readonly busy = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly result = signal<DuplicateCustomerCase | null>(null);
  readonly confirming = signal(false);
  readonly form = this.fb.group({
    first: [0, [Validators.required, Validators.min(1)]],
    second: [0, [Validators.required, Validators.min(1)]],
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.result.set(null));
  }

  preview(): void {
    if (this.form.invalid || this.busy()) return;
    const { first, second } = this.form.getRawValue();
    this.result.set(null);
    this.confirming.set(false);
    this.errorKey.set(first === second ? 'users.duplicates.failed' : null);
    if (first === second) return;

    this.busy.set(true);
    this.form.disable({ emitEvent: false });
    this.api
      .previewDuplicateCase(first, second)
      .pipe(
        finalize(() => {
          this.form.enable({ emitEvent: false });
          this.busy.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => this.result.set(result ?? null),
        error: () => this.errorKey.set('users.duplicates.failed'),
      });
  }

  canResolve(review: DuplicateCustomerCase): boolean {
    return (
      review.surviving_customer_id !== null &&
      review.proof_complete &&
      !review.financial_review_required
    );
  }

  resolve(review: DuplicateCustomerCase): void {
    if (this.busy() || !this.confirming() || !this.canResolve(review)) return;
    this.busy.set(true);
    this.errorKey.set(null);
    this.form.disable({ emitEvent: false });
    this.api
      .resolveDuplicateCase(review.id)
      .pipe(
        finalize(() => {
          this.form.enable({ emitEvent: false });
          this.busy.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.result.set({ ...review, resolved_at: new Date().toISOString() });
          this.confirming.set(false);
        },
        error: () => {
          this.confirming.set(false);
          this.errorKey.set('users.duplicates.resolveFailed');
        },
      });
  }
}
