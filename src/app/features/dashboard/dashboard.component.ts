import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <section class="app-panel">
      <div class="app-panel__body">
        <h2>{{ 'page.dashboard.title' | translate }}</h2>
        <p class="app-muted">{{ 'page.dashboard.placeholder' | translate }}</p>
      </div>
    </section>
  `,
})
export class DashboardComponent {}
