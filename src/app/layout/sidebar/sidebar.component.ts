import { CdkTrapFocus } from '@angular/cdk/a11y';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { MAIN_CONTENT_ID } from '@core/a11y/route-focus.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

interface NavSection {
  readonly section: string;
  readonly items: readonly NavItem[];
}

/**
 * Tagus navigation with permission-filtered sections and recursive Material
 * expansion panels. The same tree serves the desktop rail and the drawer.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    AppImageComponent,
    CdkTrapFocus,
    MatExpansionModule,
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
  ],
  host: {
    '[attr.inert]': "collapse.drawerViewport() && !collapse.drawerOpen() ? '' : null",
  },
  template: `
    <div
      class="sidebar-scrim"
      [class.visible]="collapse.drawerOpen()"
      aria-hidden="true"
      (click)="closeDrawer()"
    ></div>

    <aside
      id="app-sidebar-panel"
      class="sidebar-area"
      tabindex="-1"
      [cdkTrapFocus]="collapse.drawerOpen()"
      [class.active]="collapse.collapsed()"
      [attr.role]="collapse.drawerOpen() ? 'dialog' : null"
      [attr.aria-modal]="collapse.drawerOpen() ? 'true' : null"
      [attr.aria-label]="collapse.drawerOpen() ? ('nav.primary' | translate) : null"
      (keydown.escape)="closeDrawer($event)"
    >
      <div class="logo">
        <a routerLink="/dashboard" class="logo-link" [attr.aria-label]="'nav.brand' | translate">
          <img
            appImage
            loading="eager"
            class="logo-mark"
            src="cartjoin-mark.svg"
            width="30"
            height="30"
            alt=""
          />
          <span class="logo-text">{{ 'nav.brand' | translate }}</span>
        </a>
        <button
          type="button"
          #drawerToggle
          class="sidebar-close"
          [hidden]="!collapse.collapsed()"
          [attr.aria-label]="
            (collapse.drawerOpen() ? 'actions.close' : 'nav.toggleSidebar') | translate
          "
          (click)="closeSidebar()"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      </div>

      <nav class="sidebar-menu sidebar-scroll-area" [attr.aria-label]="'nav.primary' | translate">
        @for (group of navSections(); track group.section) {
          <section class="sidebar-section">
            @if (group.section) {
              <h2 class="sub-title">{{ group.section | translate }}</h2>
            }
            <mat-accordion [displayMode]="'flat'" [multi]="true">
              @for (item of group.items; track item.id) {
                @if (item.route) {
                  <a
                    class="sidebar-menu-link"
                    [attr.aria-label]="item.label | translate"
                    [routerLink]="item.route"
                    routerLinkActive="active"
                    [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                    #leafActive="routerLinkActive"
                    [attr.aria-current]="leafActive.isActive ? 'page' : null"
                  >
                    <i [class]="item.icon" aria-hidden="true"></i>
                    <span class="title">{{ item.label | translate }}</span>
                  </a>
                } @else {
                  <mat-expansion-panel
                    [expanded]="isOpen(item)"
                    (opened)="setOpen(item, true)"
                    (closed)="setOpen(item, false)"
                  >
                    <mat-expansion-panel-header
                      [class.is-active-trail]="activeTrail().has(item.id)"
                      [attr.aria-label]="item.label | translate"
                    >
                      <mat-panel-title>
                        <i [class]="item.icon" aria-hidden="true"></i>
                        <span class="title">{{ item.label | translate }}</span>
                      </mat-panel-title>
                    </mat-expansion-panel-header>
                    <ul class="sidebar-sub-menu">
                      <ng-container
                        [ngTemplateOutlet]="subLevel"
                        [ngTemplateOutletContext]="{ $implicit: item.children }"
                      />
                    </ul>
                  </mat-expansion-panel>
                }
              }
            </mat-accordion>
          </section>
        }
      </nav>
    </aside>

    <!--
      Levels 2 and 3. Recursive: a nested group re-enters this same template,
      which is what keeps L2 and L3 on one code path and one set of styles.
    -->
    <ng-template #subLevel let-items>
      @for (child of items; track child.id) {
        <li class="sidemenu-item">
          @if (child.route) {
            <a
              class="sidemenu-link"
              [routerLink]="child.route"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: child.exact ?? false }"
              #childActive="routerLinkActive"
              [attr.aria-current]="childActive.isActive ? 'page' : null"
            >
              <span class="title">{{ child.label | translate }}</span>
            </a>
          } @else {
            <mat-accordion [displayMode]="'flat'" [multi]="true">
              <mat-expansion-panel
                [expanded]="isOpen(child)"
                (opened)="setOpen(child, true)"
                (closed)="setOpen(child, false)"
              >
                <mat-expansion-panel-header [class.is-active-trail]="activeTrail().has(child.id)">
                  <mat-panel-title>
                    <span class="title">{{ child.label | translate }}</span>
                  </mat-panel-title>
                </mat-expansion-panel-header>
                <ul class="sidebar-sub-menu">
                  <ng-container
                    [ngTemplateOutlet]="subLevel"
                    [ngTemplateOutletContext]="{ $implicit: child.children }"
                  />
                </ul>
              </mat-expansion-panel>
            </mat-accordion>
          }
        </li>
      }
    </ng-template>
  `,
})
export class SidebarComponent {
  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly collapse = inject(SidebarCollapseService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly drawerToggle = viewChild<ElementRef<HTMLButtonElement>>('drawerToggle');
  private readonly url = signal(this.router.url);

  /** Open panels, keyed by `NavItem.id` — labels repeat across the tree. */
  private readonly expandedSignal = signal<ReadonlySet<string>>(new Set());

  readonly visibleItems = computed(() => this.items().flatMap((item) => this.filterItem(item)));

  /** Consecutive permission-filtered items grouped under their Tagus `.sub-title`. */
  readonly navSections = computed<readonly NavSection[]>(() => {
    const sections: NavSection[] = [];

    for (const item of this.visibleItems()) {
      const label = item.section ?? '';
      const current = sections[sections.length - 1];

      if (current && current.section === label) {
        sections[sections.length - 1] = { section: label, items: [...current.items, item] };
      } else {
        sections.push({ section: label, items: [item] });
      }
    }

    return sections.filter((section) => section.section !== '' || sections.length === 1);
  });

  readonly activeTrail = computed<ReadonlySet<string>>(() => {
    const url = this.url();
    const activeTrail = new Set<string>();

    const walk = (items: readonly NavItem[], ancestors: readonly string[]): void => {
      for (const item of items) {
        if (item.children?.length) {
          walk(item.children, [...ancestors, item.id]);
          continue;
        }
        if (item.route !== undefined && matchesUrl(url, item.route)) {
          for (const id of ancestors) {
            activeTrail.add(id);
          }
        }
      }
    };

    walk(this.visibleItems(), []);
    return activeTrail;
  });

  constructor() {
    this.expandActiveGroup();

    afterRenderEffect(() => {
      if (this.collapse.drawerOpen()) {
        this.drawerToggle()?.nativeElement.focus({ preventScroll: true });
      }
    });

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.url.set(event.urlAfterRedirects);
        this.expandActiveGroup();
        if (this.collapse.drawerOpen()) {
          // The route focus service runs while the main content is still inert.
          this.collapse.close();
          this.focusAfterRender(MAIN_CONTENT_ID);
        }
      }
    });
  }

  isOpen(item: NavItem): boolean {
    return this.expandedSignal().has(item.id);
  }

  setOpen(item: NavItem, open: boolean): void {
    this.expandedSignal.update((current) => {
      const next = new Set(current);
      if (open) {
        next.add(item.id);
      } else {
        next.delete(item.id);
      }
      return next;
    });
  }

  closeDrawer(event?: Event): void {
    if (!this.collapse.drawerOpen()) return;

    event?.preventDefault();
    this.closeSidebar();
  }

  closeSidebar(): void {
    this.collapse.close();
    this.focusAfterRender('header-sidebar-toggle');
  }

  private expandActiveGroup(): void {
    const activeTrail = this.activeTrail();
    if (activeTrail.size > 0) {
      this.expandedSignal.update((current) => new Set([...current, ...activeTrail]));
    }
  }

  private focusAfterRender(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  /**
   * Drops leaves the role cannot see, then drops groups left empty. A group
   * left with exactly **one** surviving child and no route of its own is
   * replaced by that child: a `commission.report`-only role would otherwise
   * open Finance → Commissions → Commission reports — three chevrons for one
   * link — and a `cities.show`-only role four. The hoisted child inherits the
   * group's `section` so it stays under the right `.sub-title`.
   */
  private filterItem(item: NavItem): readonly NavItem[] {
    const role = this.session.admin()?.role ?? null;

    if (item.children?.length) {
      const children = item.children.flatMap((child) => this.filterItem(child));

      if (children.length === 0) {
        return [];
      }
      const [only] = children;
      if (children.length === 1 && only !== undefined && item.route === undefined) {
        return [{ ...only, section: only.section ?? item.section }];
      }
      return [{ ...item, children }];
    }

    return this.permissions.hasAny(role, item.permission) ? [item] : [];
  }
}

/** Segment-aware prefix match, mirroring `routerLinkActive` with `exact: false`. */
function matchesUrl(url: string, route: string): boolean {
  const path = url.split(/[?#]/)[0] ?? url;
  return path === route || path.startsWith(`${route}/`);
}
