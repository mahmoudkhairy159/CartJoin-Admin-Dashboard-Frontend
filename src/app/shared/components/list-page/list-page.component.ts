import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ListStatus } from '@shared/utils/list-page';

/**
 * Shared server-paginated list shell. Every feature list page hand-repeated
 * the same four-way branch — loading, error, filtered-empty, true-empty —
 * around its `app-data-table`; this collapses that chrome the same way
 * `app-detail-page` does for single-record screens.
 *
 * Deliberately keyed off `hasData` (whether `ListPageController.page()` is
 * non-null) rather than `status()` alone: once a page has loaded once, a
 * later `loading` (refetch) or `error` (failed refetch) keeps the stale table
 * on screen. A failed refetch leaves the last results available with a
 * compact retry alert. A first-load error takes over the body.
 *
 * The table markup itself is the caller's `<ng-content>` — this component
 * owns only the state switch and the empty-state copy, never columns,
 * filters, sort or paging.
 */
@Component({
  selector: 'app-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  template: `
    @if (status() === 'loading' && !hasData()) {
      <app-loading-block layout="table" [columnCount]="columnCount()" [label]="loadingLabel()" />
    } @else if (status() === 'error' && !hasData()) {
      <app-error-state
        [title]="errorTitle()"
        [message]="errorMessage()"
        [retryLabel]="retryLabel()"
        (retry)="retry.emit()"
      />
    } @else if (hasData()) {
      @if (status() === 'error') {
        <app-alert tone="warning" [title]="errorTitle()">
          <div class="app-list-page__refresh-error">
            <span dir="auto">{{ errorMessage() }}</span>
            <app-action-button variant="secondary" (clicked)="retry.emit()">
              {{ retryLabel() }}
            </app-action-button>
          </div>
        </app-alert>
      }
      <div
        class="app-list-page__body"
        [class.is-refreshing]="isRefreshing()"
        [attr.aria-busy]="isRefreshing() ? 'true' : null"
      >
        @if (hasItems()) {
          <ng-content />
        } @else if (isFiltered()) {
          <app-empty-state
            [attr.data-testid]="filteredEmptyTestId()"
            [icon]="filteredEmptyIcon()"
            [title]="filteredEmptyTitle()"
            [description]="filteredEmptyDescription()"
            [actionLabel]="filteredEmptyActionLabel()"
            (action)="clearFilters.emit()"
          />
        } @else {
          <app-empty-state
            [attr.data-testid]="emptyTestId()"
            [icon]="emptyIcon()"
            [title]="emptyTitle()"
            [description]="emptyDescription()"
            [actionLabel]="emptyActionLabel()"
            (action)="emptyAction.emit()"
          />
        }
      </div>
    }
  `,
  styles: `
    .app-list-page__refresh-error {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--appSpace2) var(--appSpace4);
    }
  `,
})
export class ListPageComponent {
  readonly status = input.required<ListStatus>();
  /** `!!ListPageController.page()` — whether a page has loaded at least once. */
  readonly hasData = input.required<boolean>();
  /** `ListPageController.page()!.items.length > 0`, meaningless while `!hasData()`. */
  readonly hasItems = input.required<boolean>();
  readonly isFiltered = input.required<boolean>();

  readonly columnCount = input(4);
  readonly loadingLabel = input.required<string>();

  readonly errorTitle = input.required<string>();
  readonly errorMessage = input.required<string>();
  readonly retryLabel = input.required<string>();

  readonly filteredEmptyIcon = input('ri-filter-off-line');
  readonly filteredEmptyTitle = input.required<string>();
  readonly filteredEmptyDescription = input.required<string>();
  readonly filteredEmptyActionLabel = input.required<string>();
  /** Only the pages whose original markup carried one need to set this. */
  readonly filteredEmptyTestId = input<string | null>(null);

  readonly emptyIcon = input.required<string>();
  readonly emptyTitle = input.required<string>();
  readonly emptyDescription = input.required<string>();
  readonly emptyActionLabel = input<string | null>(null);
  readonly emptyTestId = input<string | null>(null);

  readonly retry = output<void>();
  readonly clearFilters = output<void>();
  readonly emptyAction = output<void>();

  readonly isRefreshing = computed(() => this.hasData() && this.status() === 'loading');
}
