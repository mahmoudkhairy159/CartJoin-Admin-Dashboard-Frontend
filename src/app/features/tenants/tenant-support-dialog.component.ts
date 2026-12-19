import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, finalize, switchMap } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import {
  TenantSupportApiService,
  TenantSupportSession,
  TenantSupportSnapshot,
} from './services/tenant-support-api.service';

type SupportTenant = { id: number; name: string };

@Component({
  selector: 'app-tenant-support-dialog',
  imports: [
    DialogShellComponent,
    LocalDateTimePipe,
    MatButtonModule,
    MatDialogModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog-shell
      [title]="'tenants.support.title' | translate"
      [subtitle]="tenant.name"
      [busy]="busy()"
      size="md"
      (closeRequested)="close()"
    >
      <div mat-dialog-content>
        <p>{{ 'tenants.support.sandbox' | translate }}</p>
        @if (error(); as message) {
          <p role="alert">{{ message | translate }}</p>
        }
        @if (session(); as currentSession) {
          <p>
            {{ 'tenants.support.expires' | translate }}
            {{ currentSession.expires_at | localDateTime }}
          </p>
          @if (snapshot(); as view) {
            <dl class="row">
              <dt class="col-6">{{ 'tenants.support.lifecycle' | translate }}</dt>
              <dd class="col-6">
                {{ 'tenants.support.states.' + view.tenant.lifecycle_state | translate }}
              </dd>
              <dt class="col-6">{{ 'tenants.support.storefront' | translate }}</dt>
              <dd class="col-6">
                {{
                  (view.tenant.launch_required && !view.tenant.launched_at
                    ? 'tenants.support.staged'
                    : 'tenants.support.unstaged'
                  ) | translate
                }}
              </dd>
              <dt class="col-6">{{ 'tenants.support.branches' | translate }}</dt>
              <dd class="col-6">{{ view.counts.active_branches }} / {{ view.counts.branches }}</dd>
              <dt class="col-6">{{ 'tenants.support.staff' | translate }}</dt>
              <dd class="col-6">{{ view.counts.active_staff }} / {{ view.counts.staff }}</dd>
            </dl>
          }
        } @else {
          <label class="d-block mb-8" for="tenant-support-reason">{{
            'tenants.support.reason' | translate
          }}</label>
          <textarea
            id="tenant-support-reason"
            class="input-control"
            rows="3"
            maxlength="500"
            required
            [formControl]="reason"
            dir="auto"
          ></textarea>
        }
      </div>
      <mat-dialog-actions align="end">
        @if (session()) {
          @if (error()) {
            <button mat-button type="button" (click)="dismiss()" [disabled]="busy()">
              {{ 'tenants.support.closeView' | translate }}
            </button>
          }
          <button mat-button type="button" (click)="load()" [disabled]="busy()">
            {{ 'tenants.support.refresh' | translate }}
          </button>
          <button mat-flat-button type="button" (click)="close()" [disabled]="busy()">
            {{ 'tenants.support.end' | translate }}
          </button>
        } @else {
          <button mat-button type="button" (click)="close()" [disabled]="busy()">
            {{ 'dialog.cancel' | translate }}
          </button>
          <button
            mat-flat-button
            type="button"
            (click)="open()"
            [disabled]="busy() || reason.value.trim().length < 5"
          >
            {{ 'tenants.support.open' | translate }}
          </button>
        }
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
})
export class TenantSupportDialogComponent {
  readonly tenant = inject<SupportTenant>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<TenantSupportDialogComponent>);
  private readonly api = inject(TenantSupportApiService);
  private readonly destroyRef = inject(DestroyRef);
  private expiryTimer?: ReturnType<typeof setTimeout>;
  readonly reason = inject(NonNullableFormBuilder).control('', [
    Validators.required,
    Validators.maxLength(500),
  ]);
  readonly session = signal<TenantSupportSession | null>(null);
  readonly snapshot = signal<TenantSupportSnapshot | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.expiryTimer));
  }

  open(): void {
    const reason = this.reason.value.trim();
    if (this.busy() || this.session() || this.reason.invalid || reason.length < 5) return;
    this.busy.set(true);
    this.error.set(null);
    this.api
      .open(this.tenant.id, reason)
      .pipe(
        switchMap((session) => {
          if (!session) {
            this.error.set('errors.generic');
            return EMPTY;
          }
          this.session.set(session);
          this.expiryTimer = setTimeout(
            () => {
              this.session.set(null);
              this.snapshot.set(null);
              this.error.set('tenants.support.expired');
            },
            Math.max(0, Date.parse(session.expires_at) - Date.now()),
          );
          return this.api.view(this.tenant.id, session.id);
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (snapshot) => {
          if (snapshot?.session.id === this.session()?.id) this.snapshot.set(snapshot ?? null);
        },
        error: (failure: ApiError) => this.showError(failure),
      });
  }

  load(): void {
    const session = this.session();
    if (!session || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api
      .view(this.tenant.id, session.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (snapshot) => {
          if (snapshot?.session.id === this.session()?.id) this.snapshot.set(snapshot ?? null);
        },
        error: (failure: ApiError) => this.showError(failure),
      });
  }

  close(): void {
    const session = this.session();
    if (this.busy()) return;
    if (!session) {
      this.dialog.close();
      return;
    }
    this.busy.set(true);
    this.api
      .revoke(this.tenant.id, session.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => this.dialog.close(),
        error: (failure: ApiError) => {
          if (failure.statusCode === 404 || failure.statusCode === 403) this.dialog.close();
          else this.showError(failure);
        },
      });
  }

  dismiss(): void {
    if (!this.busy()) this.dialog.close();
  }

  private showError(failure: ApiError): void {
    this.error.set(failure.errors?.['reason']?.[0] || failure.message || 'errors.generic');
    if (failure.statusCode === 404 || failure.statusCode === 403) {
      clearTimeout(this.expiryTimer);
      this.snapshot.set(null);
      this.session.set(null);
    }
  }
}
