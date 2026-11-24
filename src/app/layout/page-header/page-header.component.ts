import { I18nService } from '@core/i18n/i18n.service';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  ActivatedRoute,
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';

interface Crumb {
  readonly label: string;
  readonly path: string;
  readonly active: boolean;
}

/**
 * Ported from Tagus's `.breadcrumb-card` header block that opens every page
 * (`<h1>` + `ol.breadcrumb`), rendered from the activated route chain instead
 * of being hand-written per screen. Each route contributes its `data.title`
 * translation key; the deepest one is the active crumb.
 */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    @if (title() !== 'page.dashboard.title') {
      <div class="breadcrumb-card app-page-heading">
        <h1 class="mb-0 app-page-heading__title">{{ title() | translate }}</h1>
        @if (hasCrumbs()) {
          <ol class="breadcrumb mb-0 ps-0">
            <li class="breadcrumb-item">
              <a routerLink="/dashboard">{{ 'nav.dashboard' | translate }}</a>
            </li>
            @for (crumb of crumbs(); track crumb.path) {
              <li class="breadcrumb-item" [class.active]="crumb.active">
                @if (crumb.active) {
                  {{ crumb.label | translate }}
                } @else {
                  <a [routerLink]="crumb.path">{{ crumb.label | translate }}</a>
                }
              </li>
            }
          </ol>
        }
      </div>
    }
  `,
  styles: `
    .app-page-heading .breadcrumb {
      padding-inline: 0 !important;
      margin-inline: 0 !important;
    }
    .app-page-heading .breadcrumb-item:first-child {
      padding-inline-start: 0;
      margin-inline-start: 0;
    }
    .app-page-heading .breadcrumb-item:first-child a {
      padding-inline-start: 0 !important;
    }
  `,
})
export class PageHeaderComponent {
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly crumbsSignal = signal<readonly Crumb[]>([]);
  private readonly titleSignal = signal<string>('page.dashboard.title');

  readonly crumbs = computed(() => {
    this.i18n.language();
    this.i18n.catalogueVersion();
    const result: Crumb[] = [];
    for (const crumb of this.crumbsSignal()) {
      const previous = result.at(-1);
      if (previous && (previous.path === crumb.path
        || this.i18n.instant(previous.label) === this.i18n.instant(crumb.label))) {
        result.pop();
      }
      result.push(crumb);
    }
    return result;
  });
  readonly title = this.titleSignal.asReadonly();

  readonly hasCrumbs = computed(() => this.crumbsSignal().length > 0);

  constructor() {
    this.collect();

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.collect();
      }
    });
  }

  private collect(): void {
    const crumbs: Crumb[] = [];
    let path = '';
    let node: ActivatedRouteSnapshot | null = this.route.root.snapshot;

    while (node) {
      path += node.url.map((segment) => `/${segment.path}`).join('');
      const label = node.data['title'];

      if (typeof label === 'string' && path !== '' && path !== '/dashboard') {
        crumbs.push({ label, path, active: false });
      }

      node = node.firstChild;
    }

    const last = crumbs.length ? crumbs[crumbs.length - 1] : null;
    this.titleSignal.set('page.dashboard.title');
    if (last) {
      crumbs[crumbs.length - 1] = { ...last, active: true };
      this.titleSignal.set(last.label);
    }

    this.crumbsSignal.set(crumbs);
  }
}
