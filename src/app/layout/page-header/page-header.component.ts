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
      <header class="app-page-heading">
        <h1 class="mb-0 app-page-heading__title">{{ title() | translate }}</h1>
        @if (hasCrumbs()) {
          <nav [attr.aria-label]="'nav.breadcrumb' | translate">
            <ol class="app-page-heading__crumbs">
              <li>
                <a routerLink="/dashboard">{{ 'nav.dashboard' | translate }}</a>
              </li>
              @for (crumb of crumbs(); track crumb.path) {
                <li [attr.aria-current]="crumb.active ? 'page' : null">
                  @if (crumb.active) {
                    <span>{{ crumb.label | translate }}</span>
                  } @else {
                    <a [routerLink]="crumb.path">{{ crumb.label | translate }}</a>
                  }
                </li>
              }
            </ol>
          </nav>
        }
      </header>
    }
  `,
  styles: `
    .app-page-heading {
      padding-block-end: var(--appSpace3);
      border-block-end: var(--appHairlineWidth) solid var(--appHairlineColor);
    }

    .app-page-heading__title,
    nav {
      max-inline-size: 100%;
      overflow-wrap: anywhere;
    }

    .app-page-heading__crumbs {
      display: flex;
      flex-wrap: wrap;
      gap: var(--appSpace1) var(--appSpace2);
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--appMutedTextColor);
      font-size: var(--appTextLabel);
      line-height: var(--appLeadingBody);

      li {
        display: flex;
        align-items: baseline;
        gap: var(--appSpace2);
        min-inline-size: 0;
      }

      li + li::before {
        flex: none;
        inline-size: var(--appSpace1);
        block-size: var(--appSpace1);
        align-self: center;
        border-radius: 50%;
        background: currentColor;
        content: '';
      }

      a {
        color: var(--appLinkColor);
      }

      a:hover {
        text-decoration: underline;
      }

      [aria-current='page'] {
        color: var(--appHeadingColor);
      }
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
      if (
        previous &&
        (previous.path === crumb.path ||
          this.i18n.instant(previous.label) === this.i18n.instant(crumb.label))
      ) {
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
