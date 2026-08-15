import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [ErrorStateComponent, TranslatePipe],
  template: `<app-error-state
    [title]="'errors.notFound.title' | translate"
    [message]="'errors.notFound.message' | translate"
    [retryLabel]="null"
  />`,
})
export class NotFoundComponent {}
