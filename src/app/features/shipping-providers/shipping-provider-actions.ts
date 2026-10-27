import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

export interface ShippingProviderActionTarget {
  id: number;
  code: string;
  name: string;
}

export interface ShippingProviderMutations {
  destroy(id: number): Observable<unknown>;
}

export interface ShippingProviderActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Delete-confirm only — there is no toggle-is-active endpoint on this admin
 * surface (`status` is settable only through the full update form), unlike
 * Currencies' separate `/activate`/`/deactivate` actions.
 */
export function createShippingProviderActions(api: ShippingProviderMutations) {
  const confirm = createConfirmAction();

  return {
    confirmDelete(
      target: ShippingProviderActionTarget,
      outcome: ShippingProviderActionOutcome,
    ): void {
      const data: ConfirmDialogData = {
        title: 'shippingProviders.delete.title',
        body: 'shippingProviders.delete.prompt',
        bodyParams: { code: target.code, name: target.name },
        confirmLabel: 'shippingProviders.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'shippingProviders.delete.success',
        onSuccess: outcome.onSuccess,
        // SHIPPROV-OPEN-2: destroy on an unknown id returns 500, not 404. The
        // caller (list/detail component) supplies `onError` to recognise that
        // case — e.g. the detail page treats a 5xx after a successful GET as
        // "vanished, refresh" — and returning `true` there suppresses the
        // generic error toast `createConfirmAction` would otherwise show.
        onError: (error) => outcome.onError?.(error) === true,
      });
    },
  };
}
