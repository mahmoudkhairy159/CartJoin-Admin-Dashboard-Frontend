import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { CurrencyLookupService } from './services/currency-lookup.service';

export interface CurrencyActionTarget {
  id: number;
  name: string;
  code: string;
  is_active: 0 | 1;
}

export interface CurrencyMutations {
  destroy(id: number): Observable<unknown>;
  activate(id: number): Observable<unknown>;
  deactivate(id: number): Observable<unknown>;
}

export interface CurrencyActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

export function createCurrencyActions(api: CurrencyMutations) {
  const confirm = createConfirmAction();
  const lookup = inject(CurrencyLookupService);
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const statusChangingId = signal<number | null>(null);

  return {
    statusChangingId: statusChangingId.asReadonly(),

    confirmDelete(target: CurrencyActionTarget, outcome: CurrencyActionOutcome): void {
      const data: ConfirmDialogData = {
        title: 'currencies.delete.title',
        body: 'currencies.delete.prompt',
        bodyParams: { code: target.code, name: target.name },
        confirmLabel: 'currencies.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'currencies.delete.success',
        onSuccess: () => {
          lookup.invalidate();
          outcome.onSuccess();
        },
        onError: (error) => {
          if (outcome.onError?.(error) === true) {
            return true;
          }
          if (error.statusCode >= 500) {
            toast.error('currencies.delete.inUse');
            return true;
          }
          return false;
        },
      });
    },

    changeStatus(target: CurrencyActionTarget, outcome: CurrencyActionOutcome): void {
      if (statusChangingId() !== null) {
        return;
      }

      const request = target.is_active === 1 ? api.deactivate(target.id) : api.activate(target.id);
      statusChangingId.set(target.id);
      request.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: () => {
          statusChangingId.set(null);
          lookup.invalidate();
          toast.success(
            target.is_active === 1
              ? 'currencies.statusActions.deactivate.success'
              : 'currencies.statusActions.activate.success',
          );
          outcome.onSuccess();
        },
        error: (error: ApiError) => {
          statusChangingId.set(null);
          if (outcome.onError?.(error) === true) {
            return;
          }
          toast.error(error.message);
        },
      });
    },
  };
}

