import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { DirectionService } from '@core/i18n/direction.service';
import { I18nService } from '@core/i18n/i18n.service';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly direction = inject(DirectionService);
  private readonly i18n = inject(I18nService);

  success(message: string): void {
    this.open(message, 'success');
  }

  error(message: string): void {
    this.open(message, 'error');
  }

  info(message: string): void {
    this.open(message, 'info');
  }

  private open(message: string, panelClass: string): void {
    // `instant` returns the input unchanged when it is not a known key, so a
    // server-authored message survives while our own keys get translated.
    const translatedMessage = this.i18n.instant(message);
    this.snackBar.open(translatedMessage, this.i18n.instant('actions.dismiss'), {
      duration: 5000,
      direction: this.direction.isRtl() ? 'rtl' : 'ltr',
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: ['app-toast', `app-toast-${panelClass}`],
    });
    void this.announcer.announce(
      translatedMessage,
      panelClass === 'error' ? 'assertive' : 'polite',
    );
  }
}
