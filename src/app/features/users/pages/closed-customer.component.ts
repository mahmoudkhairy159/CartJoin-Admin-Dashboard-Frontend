import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { CustomerClosure } from '../models/customer-operations.model';
import { UsersApiService } from '../services/users-api.service';

@Component({
  selector: 'app-closed-customer',
  imports: [DatePipe, RouterLink, TranslatePipe, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card p-3">
      <h1>{{ 'users.closure.title' | translate }}</h1>
      <a routerLink="..">{{ 'users.list.title' | translate }}</a>
      <form class="my-3" (submit)="lookup($event, identifier.valueAsNumber)">
        <label>
          {{ 'users.closure.id' | translate }}
          <input
            #identifier
            type="number"
            min="1"
            step="1"
            class="form-control"
            required
            [disabled]="busy()"
          />
        </label>
        <button type="submit" class="btn btn-primary" [disabled]="busy()">
          {{ 'users.closure.lookup' | translate }}
        </button>
      </form>
      @if (errorKey(); as message) {
        <p role="alert">{{ message | translate }}</p>
      }
      @if (restored()) {
        <p role="status">{{ 'users.lifecycle.restoreSuccess' | translate }}</p>
      }
      @if (account(); as owner) {
        <p>#{{ owner.id }} · {{ owner.closed_at | date: 'medium' }}</p>
        @if (hasOutstandingRecords(owner)) {
          <p role="status">{{ 'users.closure.outstanding' | translate }}</p>
        }
        @if (owner.erased_at) {
          <p role="status">{{ 'users.closure.erased' | translate }}</p>
        } @else if (confirming()) {
          <p>{{ 'users.lifecycle.restorePrompt' | translate }}</p>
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
            class="btn btn-primary"
            [disabled]="busy()"
            (click)="restore(owner.id)"
          >
            {{ 'users.actions.restore' | translate }}
          </button>
        } @else {
          <button
            type="button"
            class="btn btn-primary"
            [disabled]="busy()"
            (click)="confirming.set(true)"
          >
            {{ 'users.actions.restore' | translate }}
          </button>
          @if (!hasOutstandingRecords(owner)) {
            <div *appHasPermission="'users.erase'" class="my-3">
              @if (confirmingErase()) {
                <p>{{ 'users.closure.eraseConfirm' | translate }}</p>
                <button
                  type="button"
                  class="btn btn-secondary"
                  [disabled]="busy()"
                  (click)="confirmingErase.set(false)"
                >
                  {{ 'actions.cancel' | translate }}
                </button>
                <button
                  type="button"
                  class="btn btn-danger"
                  [disabled]="busy()"
                  (click)="erase(owner.id)"
                >
                  {{ 'users.closure.erase' | translate }}
                </button>
              } @else {
                <button
                  type="button"
                  class="btn btn-danger"
                  [disabled]="busy()"
                  (click)="confirmingErase.set(true)"
                >
                  {{ 'users.closure.erase' | translate }}
                </button>
              }
            </div>
          }
        }
      }
    </section>
  `,
})
export class ClosedCustomerComponent {
  private readonly api = inject(UsersApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly account = signal<CustomerClosure | null>(null);
  readonly busy = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly restored = signal(false);
  readonly confirming = signal(false);
  readonly confirmingErase = signal(false);

  hasOutstandingRecords(account: CustomerClosure): boolean {
    return Object.values(account.retention_review ?? {}).some((count) => count > 0);
  }

  lookup(event: Event, id: number): void {
    event.preventDefault();
    if (!Number.isSafeInteger(id) || id < 1 || this.busy()) return;
    this.account.set(null);
    this.restored.set(false);
    this.confirming.set(false);
    this.confirmingErase.set(false);
    this.errorKey.set(null);
    this.busy.set(true);
    this.api
      .closure(id)
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (account) => this.account.set(account ?? null),
        error: () => this.errorKey.set('users.closure.lookupFailed'),
      });
  }

  restore(id: number): void {
    if (this.busy() || !this.confirming()) return;
    this.busy.set(true);
    this.errorKey.set(null);
    this.api
      .restoreAccount(id)
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.account.set(null);
          this.restored.set(true);
          this.confirming.set(false);
        },
        error: () => {
          this.confirming.set(false);
          this.errorKey.set('users.closure.restoreFailed');
        },
      });
  }

  erase(id: number): void {
    if (this.busy() || !this.confirmingErase()) return;
    this.busy.set(true);
    this.errorKey.set(null);
    this.api
      .eraseAccount(id)
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.account.update((owner) =>
            owner ? { ...owner, erased_at: new Date().toISOString() } : null,
          );
          this.confirmingErase.set(false);
        },
        error: () => {
          this.confirmingErase.set(false);
          this.errorKey.set('users.closure.eraseFailed');
        },
      });
  }
}
