import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiClient } from '@core/api/api-client.service';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { Paginated } from '@core/models/paginated.model';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';

interface BillingNotice {
  id: number;
  action: string;
  created_at: string;
  processed_at?: string | null;
  can_retry?: boolean;
  deliveries: {
    id: number;
    channel: 1 | 2;
    status: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped' | 'uncertain';
    attempts: number;
    updated_at: string;
  }[];
}

@Component({
  selector: 'app-billing-notices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCardModule,
    TranslatePipe,
    HasPermissionDirective,
    LocalDateTimePipe,
  ],
  template: `
    <mat-card>
      <h2>{{ 'planNotices.title' | translate }}</h2>
      <button mat-button type="button" [disabled]="loading()" (click)="refresh()">
        {{ 'planNotices.refresh' | translate }}
      </button>
      @if (loading()) {
        <p role="status">{{ 'billing.loading' | translate }}</p>
      }
      @if (error()) {
        <p role="alert">{{ 'planNotices.error' | translate }}</p>
      }
      @if (retryState() === 'sent') {
        <p role="status">{{ 'planNotices.retryQueued' | translate }}</p>
      }
      @if (retryState() === 'error') {
        <p role="alert">{{ 'planNotices.retryError' | translate }}</p>
      }
      @if (result(); as page) {
        @if (page.items.length) {
          <div class="notice-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">{{ 'planNotices.event' | translate }}</th>
                  <th scope="col">{{ 'planNotices.created' | translate }}</th>
                  <th scope="col">{{ 'planNotices.deliveries' | translate }}</th>
                  <th scope="col">{{ 'billing.actions' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (notice of page.items; track notice.id) {
                  <tr>
                    <th scope="row">
                      @let key = 'planNotices.events.' + notice.action;
                      @let label = key | translate;
                      {{ label === key ? notice.action : label }}
                    </th>
                    <td>{{ notice.created_at | localDateTime }}</td>
                    <td>
                      @if (notice.deliveries.length) {
                        <ul>
                          @for (delivery of notice.deliveries; track delivery.id) {
                            <li>
                              {{
                                (delivery.channel === 1 ? 'planNotices.inApp' : 'planNotices.email')
                                  | translate
                              }}
                              · {{ 'planNotices.status.' + delivery.status | translate }} ·
                              {{ 'planNotices.attempts' | translate: { count: delivery.attempts } }}
                            </li>
                          }
                        </ul>
                      } @else if (notice.processed_at) {
                        {{ 'planNotices.processed' | translate }}
                        {{ notice.processed_at | localDateTime }}
                      } @else {
                        {{ 'planNotices.noDeliveryDetails' | translate }}
                      }
                    </td>
                    <td>
                      @if (canRetry(notice)) {
                        <button
                          mat-stroked-button
                          type="button"
                          *appHasPermission="'subscriptions.manage'"
                          [disabled]="retryState() === 'sending'"
                          (click)="retry(notice.id)"
                        >
                          {{ 'planNotices.retryDelivery' | translate }}
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (page.pagination.last_page > 1) {
            <div>
              <button
                mat-button
                type="button"
                [disabled]="page.pagination.current_page <= 1"
                (click)="goToPage(page.pagination.current_page - 1)"
              >
                {{ 'planNotices.previous' | translate }}
              </button>
              <button
                mat-button
                type="button"
                [disabled]="page.pagination.current_page >= page.pagination.last_page"
                (click)="goToPage(page.pagination.current_page + 1)"
              >
                {{ 'planNotices.next' | translate }}
              </button>
            </div>
          }
        } @else {
          <p>{{ 'planNotices.empty' | translate }}</p>
        }
      }
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      margin-block: 20px;
    }
    mat-card {
      padding: 20px;
    }
    .notice-table {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 12px;
      text-align: start;
      vertical-align: top;
    }
    ul {
      margin-block: 0;
      padding-inline-start: 20px;
    }
  `,
})
export class BillingNoticesComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly tenantId = input.required<number>();
  private readonly cursor = signal<{ tenantId: number; page: number } | null>(null);
  private readonly revision = signal(0);
  private readonly snapshots = signal<{
    tenantId: number;
    result: Paginated<BillingNotice>;
  } | null>(null);
  readonly result = computed(() => {
    const value = this.snapshots();
    return value?.tenantId === this.tenantId() ? value.result : null;
  });
  readonly loading = signal(false);
  readonly error = signal(false);
  private readonly retryStatus = signal<{
    tenantId: number;
    status: 'sending' | 'sent' | 'error';
  } | null>(null);
  readonly retryState = computed(() => {
    const value = this.retryStatus();
    return value?.tenantId === this.tenantId() ? value.status : null;
  });

  constructor() {
    effect((onCleanup) => {
      const tenantId = this.tenantId();
      const cursor = this.cursor();
      const page = cursor?.tenantId === tenantId ? cursor.page : 1;
      this.revision();
      this.loading.set(true);
      this.error.set(false);
      const request = this.api
        .get<Paginated<BillingNotice>>(this.path(tenantId), { params: { page } })
        .subscribe({
          next: (result) => {
            if (tenantId !== this.tenantId()) return;
            this.loading.set(false);
            if (result) this.snapshots.set({ tenantId, result });
            else this.error.set(true);
          },
          error: () => {
            if (tenantId !== this.tenantId()) return;
            this.loading.set(false);
            this.error.set(true);
          },
        });
      onCleanup(() => request.unsubscribe());
    });
  }

  private path(tenantId: number): string {
    return `tenants/${tenantId}/subscription/notices`;
  }

  refresh(): void {
    this.revision.update((value) => value + 1);
  }

  goToPage(page: number): void {
    this.cursor.set({ tenantId: this.tenantId(), page });
  }

  canRetry(notice: BillingNotice): boolean {
    return notice.can_retry ?? notice.deliveries.some(({ status }) => status === 'failed');
  }

  retry(id: number): void {
    const tenantId = this.tenantId();
    if (this.retryState() === 'sending') return;
    this.retryStatus.set({ tenantId, status: 'sending' });
    this.api
      .post(`${this.path(tenantId)}/${id}/retry`, {})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (tenantId !== this.tenantId()) return;
          this.retryStatus.set({ tenantId, status: 'sent' });
          this.refresh();
        },
        error: () => {
          if (tenantId === this.tenantId()) this.retryStatus.set({ tenantId, status: 'error' });
        },
      });
  }
}
