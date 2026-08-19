import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ErrorPageComponent } from '@shared/components/error-page/error-page.component';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [TranslatePipe, ErrorPageComponent],
  template: `
    <app-error-page
      icon="ri-emotion-sad-line"
      [title]="'errors.notFound.title' | translate"
      [message]="'errors.notFound.message' | translate"
      [actionLabel]="'errors.backToDashboard' | translate"
    />
  `,
})
export class NotFoundComponent {}
