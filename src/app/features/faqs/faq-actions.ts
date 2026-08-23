import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface FaqActionTarget {
  id: number;
  question: string;
  is_active: 0 | 1;
}

export interface FaqMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface FaqActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

export function createFaqActions(api: FaqMutations) {
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target: FaqActionTarget, outcome: FaqActionOutcome): void {
      const data: ConfirmDialogData = {
        title: 'faqs.delete.title',
        body: 'faqs.delete.prompt',
        bodyParams: { question: target.question },
        confirmLabel: 'faqs.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'faqs.delete.success',
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target: FaqActionTarget, outcome: FaqActionOutcome): void {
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
            toast.success('faqs.toggle.success');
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
