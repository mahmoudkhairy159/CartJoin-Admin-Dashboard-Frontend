import { inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { ColorLookupService } from './services/color-lookup.service';

export interface ColorActionTarget {
  id: number;
  title: string;
  code: string;
}

export function createColorActions(api: { destroy(id: number): Observable<unknown> }) {
  const confirm = createConfirmAction();
  const lookup = inject(ColorLookupService);
  const toast = inject(ToastService);

  return {
    confirmDelete(target: ColorActionTarget, onSuccess: () => void): void {
      const data: ConfirmDialogData = {
        title: 'colors.delete.title',
        body: 'colors.delete.prompt',
        bodyParams: { title: target.title, code: target.code },
        confirmLabel: 'colors.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'colors.delete.success',
        onSuccess: () => {
          lookup.invalidate();
          onSuccess();
        },
        onError: (error: ApiError) => {
          if (error.statusCode >= 500) {
            toast.error('colors.delete.inUse');
            return true;
          }
          return false;
        },
      });
    },
  };
}
