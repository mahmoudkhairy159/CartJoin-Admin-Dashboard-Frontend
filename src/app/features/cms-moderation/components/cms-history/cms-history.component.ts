import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';

interface CmsRevisionRow {
  revision: number;
  created_at: string | null;
  created_by_id?: number | null;
  actor_id?: number | null;
}

@Component({
  selector: 'app-cms-history',
  imports: [ActionButtonComponent, DatePipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mb-25">
      <app-action-button variant="secondary" [disabled]="loading()" (clicked)="load()">
        {{ 'cms.hold.history' | translate }}
      </app-action-button>
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
      @if (rows(); as revisions) {
        <ul class="mt-8">
          @for (row of revisions; track row.revision) {
            <li>
              <bdi>#{{ row.revision }}</bdi> · {{ row.created_at | date: 'medium' }}
              @if (row.created_by_id || row.actor_id) {
                <bdi>· #{{ row.created_by_id || row.actor_id }}</bdi>
              }
            </li>
          } @empty {
            <li>{{ 'cms.hold.emptyHistory' | translate }}</li>
          }
        </ul>
      }
    </section>
  `,
})
export class CmsHistoryComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);

  readonly resource = input.required<'pages' | 'content-blocks' | 'navigation-menus'>();
  readonly recordId = input.required<number>();
  readonly rows = signal<readonly CmsRevisionRow[] | null>(null);
  readonly error = signal('');
  readonly loading = signal(false);

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .get<CmsRevisionRow[]>('cms/' + this.resource() + '/' + this.recordId() + '/revisions')
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (revisions) => this.rows.set(revisions ?? []),
        error: (error: ApiError) => this.error.set(error.message),
      });
  }
}
