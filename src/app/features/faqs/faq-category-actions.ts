import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface FaqCategoryActionTarget {
  id: number;
  name: string;
  faqs_count?: number | null;
  is_active: 0 | 1;
}

export interface FaqCategoryMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface FaqCategoryActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

export function createFaqCategoryActions(api: FaqCategoryMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: FaqCategoryActionTarget, outcome: FaqCategoryActionOutcome): void {
      const data: ConfirmDialogData = {
        title: 'faqCategories.delete.title',
        body: 'faqCategories.delete.prompt',
        bodyParams: {
          name: target.name,
          count: target.faqs_count ?? 0,
        },
        confirmLabel: 'faqCategories.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'faqCategories.delete.success',
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target: FaqCategoryActionTarget, outcome: FaqCategoryActionOutcome): void {
      if (togglingId() !== null) {
        return;
      }

      togglingId.set(target.id);
      api
        .toggleActive(target.id)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe({
          next: () => {
            togglingId.set(null);
            toast.success('faqCategories.toggle.success');
            outcome.onSuccess();
          },
          error: (error: ApiError) => {
            togglingId.set(null);
            if (outcome.onError?.(error) === true) {
              return;
            }
            toast.error(error.message);
          },
        });
    },
  };
}
