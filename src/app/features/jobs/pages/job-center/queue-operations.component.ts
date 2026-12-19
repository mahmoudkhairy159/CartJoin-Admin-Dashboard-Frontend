import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';

interface QueueOperation {
  id: string;
  kind: string;
  reference: string | null;
  queue: string;
  status: string;
  attempts: number;
}

@Component({
  selector: 'app-queue-operations',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="mb-3">
      <summary>{{ 'queueOperations.title' | translate }}</summary>
      <p>{{ 'queueOperations.note' | translate }}</p>
      <label
        >{{ 'queueOperations.status' | translate }}
        <select #status>
          <option value="">{{ 'reportExportOperations.all' | translate }}</option>
          @for (state of states; track state) {
            <option [value]="state">{{ 'queueOperations.' + state | translate }}</option>
          }
        </select>
      </label>
      <button
        type="button"
        class="btn btn-outline-primary ms-2"
        [disabled]="busy()"
        (click)="load(status.value)"
      >
        {{ 'queueOperations.load' | translate }}
      </button>
      @if (error()) {
        <p role="alert">{{ 'reportExportOperations.error' | translate }}</p>
      }
      @if (page(); as result) {
        <ul class="mt-2">
          @for (row of result.items; track row.id) {
            <li>
              <bdi>{{ row.kind }}</bdi> · <bdi>{{ row.queue }}</bdi> ·
              {{ 'queueOperations.' + row.status | translate }} · {{ row.attempts }}
              @if (row.reference) {
                <br /><bdi>{{ row.reference }}</bdi>
              }
            </li>
          } @empty {
            <li>{{ 'queueOperations.empty' | translate }}</li>
          }
        </ul>
        @if (result.pagination.next_cursor; as cursor) {
          <button
            type="button"
            class="btn btn-outline-primary"
            [disabled]="busy()"
            (click)="load(status.value, cursor)"
          >
            {{ 'queueOperations.older' | translate }}
          </button>
        }
      }
    </details>
  `,
})
export class QueueOperationsComponent {
  private readonly api = inject(ApiClient);
  private readonly destroy = inject(DestroyRef);
  readonly page = signal<Paginated<QueueOperation> | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly states = ['queued', 'running', 'retrying', 'handled', 'failed'];

  load(status: string, cursor?: string): void {
    this.busy.set(true);
    this.error.set(false);
    this.api
      .get<Paginated<QueueOperation>>('queue-operations', {
        params: { ...(status ? { status } : {}), ...(cursor ? { cursor } : {}) },
      })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (page) => this.page.set(page),
        error: () => this.error.set(true),
      });
  }
}
