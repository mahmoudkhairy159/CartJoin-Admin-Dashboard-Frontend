import { ErrorHandler, Injectable, inject } from '@angular/core';

import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  handleError(error: unknown): void {
    console.error(error);

    // An ApiError already carries a translated, server-authored message; a
    // thrown Error does not, so fall back to the generic copy.
    // ToastService translates keys and passes server prose through, so an
    // ApiError message can be handed over as-is.
    this.toast.error(isApiErrorLike(error) ? error.message : 'errors.generic');
  }
}

function isApiErrorLike(error: unknown): error is { statusCode: number; message: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}
