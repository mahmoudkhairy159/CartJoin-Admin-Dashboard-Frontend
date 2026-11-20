import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
} from '@angular/material/dialog';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { FaqListItem } from '@domain/models/faq.model';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import {
  EntitySelectComponent,
  EntitySelectQuery,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { FaqReorderListComponent } from '../faq-reorder-list/faq-reorder-list.component';

/** Everything the dialog needs from `FaqsApiService`, narrowed for testing. */
export interface FaqReorderDialogApi {
  listRecords(query: {
    tenantId: number;
    faqCategoryId?: number;
    per_page: number;
    sort: { field: string; direction: 'asc' | 'desc' };
  }): Observable<Paginated<FaqListItem> | undefined>;
  reorder(ids: readonly number[]): Observable<unknown>;
}

/**
 * The category picker is scoped to the chosen tenant, which the dialog owns, so
 * the caller supplies a lookup that takes the tenant rather than a fixed source.
 */
type FaqReorderCategoryLookup = (
  query: EntitySelectQuery,
  tenantId: number | null,
) => Observable<Paginated<DropdownOption> | undefined>;

export interface FaqReorderDialogData {
  api: FaqReorderDialogApi;
  /**
   * Reorder is tenant-wide, so a tenant must be chosen — but it is picked here
   * rather than being a precondition on the caller. The list passes whatever its
   * tenant filter holds as a prefill; `null` just means the operator starts at
   * the picker instead of at the list.
   */
  tenantId: number | null;
  /** Feeds the in-dialog tenant picker, normally `TenantsApiService.listDropdown`. */
  tenantSource: EntitySelectSource;
  /** Feeds the in-dialog category picker, scoped to the selected tenant. */
  categorySource: FaqReorderCategoryLookup;
}

/** Loaded once, then re-fetched only on retry — the drag state lives in the list. */
const REORDER_PAGE_SIZE = 1000;

/**
 * Tenant-wide FAQ reordering in Tagus's `.create-dialog-box` chrome, matching
 * `ImportDialogComponent`. A modal rather than an inline panel: the operator is
 * editing one ordered set and should not be able to page or filter the table
 * underneath it mid-drag.
 *
 * Closes with `true` when an order was saved, so the caller reloads.
 */
@Component({
  selector: 'app-faq-reorder-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogShellComponent,
    FormsModule,
    MatButtonModule,
    MatDialogContent,
    MatDialogActions,
    TranslatePipe,
    EmptyStateComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    FaqReorderListComponent,
    LoadingBlockComponent,
  ],
  template: `
    <app-dialog-shell
      class="faq-reorder-dialog"
      [title]="'faqs.reorder.title' | translate"
      closeLabel="dialog.close"
      (closeRequested)="close()"
      size="fullscreen-on-mobile"
      [busy]="saving()"
      [dirty]="pendingOrder() !== null"
    >
      <div mat-dialog-content>
        <p class="faq-reorder-dialog__description gray-color">
          {{ 'faqs.reorder.description' | translate }}
        </p>

        <div class="faq-reorder-dialog__scope">
          <app-entity-select
            [label]="'faqs.reorder.tenant' | translate"
            [placeholder]="'faqs.reorder.tenantPlaceholder' | translate"
            [source]="data.tenantSource"
            [ngModel]="tenantId()"
            (ngModelChange)="onTenantChange($event)"
          />

          <app-entity-select
            [label]="'faqs.reorder.category' | translate"
            [placeholder]="'faqs.reorder.categoryPlaceholder' | translate"
            [source]="categorySource"
            [reloadToken]="tenantId()"
            [ngModel]="categoryId()"
            (ngModelChange)="onCategoryChange($event)"
          />
        </div>

        @if (categoryId() !== null) {
          <p class="faq-reorder-dialog__scope-hint gray-color">
            {{ 'faqs.reorder.categoryScope' | translate }}
          </p>
        }

        @if (tenantId() === null) {
          <app-empty-state
            icon="ri-building-line"
            [title]="'faqs.reorder.chooseTenant.title' | translate"
            [description]="'faqs.reorder.chooseTenant.description' | translate"
          />
        } @else if (loading()) {
          <app-loading-block [label]="'faqs.reorder.loading' | translate" />
        } @else if (errorMessage(); as message) {
          <app-error-state
            [title]="'faqs.reorder.error.title' | translate"
            [message]="message | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="load()"
          />
        } @else if (items().length === 0) {
          <app-empty-state
            icon="ri-question-answer-line"
            [title]="'faqs.reorder.empty.title' | translate"
            [description]="'faqs.reorder.empty.description' | translate"
          />
        } @else {
          <app-faq-reorder-list
            [items]="items()"
            [handleLabel]="'faqs.reorder.handle' | translate"
            [listLabel]="'faqs.reorder.title' | translate"
            [busy]="saving()"
            (orderChange)="onOrderChange($event)"
          />

          @if (saveError(); as message) {
            <p class="faq-reorder-dialog__save-error" role="alert" data-testid="faq-reorder-error">
              {{ message | translate }}
            </p>
          }
        }
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="gray action-button action-button--secondary"
          type="button"
          (click)="close()"
          [disabled]="saving()"
        >
          {{ 'actions.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          color="primary"
          type="button"
          data-testid="faq-reorder-save"
          [disabled]="saving() || pendingOrder() === null"
          (click)="save()"
          class="action-button action-button--primary"
        >
          {{ (saving() ? 'faqs.reorder.saving' : 'faqs.reorder.save') | translate }}
        </button>
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
  styles: `
    @use '../../../../../styles/cartjoin-tokens' as cj;
    .faq-reorder-dialog__description {
      margin: 0 0 18px;
      line-height: 1.7;
    }

    .faq-reorder-dialog__scope {
      display: grid;
      gap: 20px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin-bottom: 20px;
    }

    .faq-reorder-dialog__scope-hint {
      margin: -8px 0 18px;
      line-height: 1.7;
    }

    @include cj.cj-down(md) {
      .faq-reorder-dialog__scope {
        grid-template-columns: 1fr;
      }
    }

    .faq-reorder-dialog__save-error {
      margin: 16px 0 0;
      color: var(--dangerColor);
    }
  `,
})
export class FaqReorderDialogComponent {
  private readonly dialogRef =
    inject<MatDialogRef<FaqReorderDialogComponent, boolean>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<FaqReorderDialogData>(MAT_DIALOG_DATA);

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  /** Kept apart from {@link errorMessage}: a failed save must not swap the list
   * out for an error state and discard the order the operator just dragged. */
  readonly saveError = signal<string | null>(null);
  readonly items = signal<readonly FaqListItem[]>([]);
  /** Null until the operator actually moves something — keeps Save inert. */
  readonly pendingOrder = signal<readonly number[] | null>(null);
  /** Prefilled from the list's tenant filter; otherwise chosen here. */
  readonly tenantId = signal<number | null>(this.data.tenantId);
  /** Optional narrowing — reordering 200 tenant FAQs at once is unusable. */
  readonly categoryId = signal<number | null>(null);

  /** `EntitySelectSource` closing over the tenant the dialog currently holds. */
  readonly categorySource: EntitySelectSource = (query) =>
    this.data.categorySource(query, this.tenantId());

  constructor() {
    this.load();
  }

  onTenantChange(tenantId: number | null): void {
    if (tenantId === this.tenantId()) {
      return;
    }

    this.tenantId.set(tenantId);
    // A different tenant is a different ordered set: drop the pending order so
    // ids from the previous tenant can never be saved against this one, and
    // clear the category, which belonged to the previous tenant.
    this.categoryId.set(null);
    this.items.set([]);
    this.load();
  }

  onCategoryChange(categoryId: number | null): void {
    if (categoryId === this.categoryId()) {
      return;
    }

    this.categoryId.set(categoryId);
    this.items.set([]);
    this.load();
  }

  load(): void {
    const tenantId = this.tenantId();
    this.pendingOrder.set(null);
    this.errorMessage.set(null);
    this.saveError.set(null);

    if (tenantId === null) {
      this.loading.set(false);
      this.items.set([]);
      return;
    }

    this.loading.set(true);

    const categoryId = this.categoryId();

    this.data.api
      .listRecords({
        tenantId,
        ...(categoryId !== null ? { faqCategoryId: categoryId } : {}),
        per_page: REORDER_PAGE_SIZE,
        // The panel's row order is the order being saved, so it has to start
        // from the stored `sort_order` rather than the list's default sort.
        sort: { field: 'sort_order', direction: 'asc' },
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.items.set(page?.items ?? []);
          this.loading.set(false);
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.loading.set(false);
        },
      });
  }

  onOrderChange(ids: readonly number[]): void {
    this.pendingOrder.set(ids);
  }

  save(): void {
    const ids = this.pendingOrder();
    if (!ids || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.saveError.set(null);
    this.data.api
      .reorder(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.dialogRef.close(true);
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          this.saveError.set(error.message || 'errors.generic');
        },
      });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
