import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [TranslatePipe],
  template: `<footer>{{ 'nav.footer' | translate }}</footer>`,
  styles: `
    footer {
      padding: var(--app-space-4) var(--app-space-6);
      color: var(--app-color-muted);
      border-top: 1px solid var(--app-color-border);
    }
  `,
})
export class FooterComponent {}
