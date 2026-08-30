import { inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { TagLookupService } from './services/tag-lookup.service';

export interface TagActionTarget {
  id: number;
  name: string;
}

export function createTagActions(api: { destroy(id: number): Observable<unknown> }) {
  const confirm = createConfirmAction();
  const lookup = inject(TagLookupService);
  const toast = inject(ToastService);

  return {
    confirmDelete(target: TagActionTarget, onSuccess: () => void): void {
      const data: ConfirmDialogData = {
        title: 'tags.delete.title',
        body: 'tags.delete.prompt',
        bodyParams: { name: target.name },
        confirmLabel: 'tags.actions.delete',
        destructive: true,
      };

      confirm.run(data, () => api.destroy(target.id), {
        success: 'tags.delete.success',
        onSuccess: () => {
          lookup.invalidate();
          onSuccess();
        },
        onError: (error: ApiError) => {
          if (error.statusCode >= 500) {
            toast.error('tags.delete.inUse');
            return true;
          }
          return false;
        },
      });
    },
  };
}
