import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <header class="page-header">
      <h1>{{ title() | translate }}</h1>
      <p>{{ breadcrumb() | translate }}</p>
    </header>
  `,
  styles: `
    .page-header {
      display: grid;
      gap: var(--app-space-1);
    }

    h1 {
      margin: 0;
      font-size: 1.5rem;
      letter-spacing: 0;
    }

    p {
      margin: 0;
      color: var(--app-color-muted);
    }
  `,
})
export class PageHeaderComponent {
  private readonly route = inject(ActivatedRoute);

  title(): string {
    return this.deepestData('title') ?? 'page.dashboard.title';
  }

  breadcrumb(): string {
    return this.deepestData('breadcrumb') ?? this.title();
  }

  private deepestData(key: string): string | undefined {
    let route = this.route.snapshot;
    while (route.firstChild) {
      route = route.firstChild;
    }

    const value = route.data[key];
    return typeof value === 'string' ? value : undefined;
  }
}
