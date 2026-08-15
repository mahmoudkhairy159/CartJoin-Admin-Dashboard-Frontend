import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';

@Component({
  selector: 'app-forbidden',
  standalone: true,
  imports: [ErrorStateComponent, TranslatePipe],
  template: `<app-error-state
    [title]="'errors.forbidden.title' | translate"
    [message]="'errors.forbidden.message' | translate"
    [retryLabel]="null"
  />`,
})
export class ForbiddenComponent {}
