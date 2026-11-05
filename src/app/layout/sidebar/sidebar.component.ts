import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { ThemeService } from '@core/preferences/theme.service';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

interface NavSection {
  readonly section: string;
  readonly items: readonly NavItem[];
}

/** Tagus's mobile breakpoint (`_sidebar.scss:1186`), where `active` means "drawer open". */
const MOBILE_BREAKPOINT = 767;

/**
 * Tagus's sidebar (`common/sidebar/sidebar.component.html`) re-implemented
 * data-driven over `NavItem[]` with permission filtering (plan §8.3), instead
 * of the template's ~900 lines of hand-written nav markup. The DOM keeps
 * Tagus's structure — `.sidebar-area`, `.logo`, `.burger-menu`,
 * `.sidebar-menu` > `mat-accordion` with `.sub-title` section headings,
 * expansion panels for parents, `sidebar-menu-link` for depth-1 routes and
 * `.sidebar-sub-menu > .sidemenu-item > .sidemenu-link` below — so the ported
 * `_sidebar.scss` styles it as-is.
 *
 * Levels 2 and 3 render through one recursive `#subLevel` template, mirroring
 * Tagus's "Multi Level Menu" markup (`tagus/.../sidebar.component.html:843-898`):
 * a nested group is a `.sidemenu-item` wrapping its own `mat-accordion`, and
 * icons stop at depth 1 (deeper levels are text plus the CSS dot).
 *
 * Icons are Remix Icon classes; Tagus mixes `flaticon-*` and `ri-*`, and the
 * plan ships Remix Icon only.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, TranslatePipe, MatExpansionModule],
  template: `
    <!--
      Mobile-only scrim. Under 767px the collapse flag opens a 250px drawer over
      the content; without a backdrop a three-level tree is easy to get lost in
      and impossible to dismiss by tapping away. Hidden (and non-interactive)
      at every larger width, where the same flag means the 60px rail.
    -->
    <div
      class="sidebar-scrim"
      [class.visible]="collapse.collapsed()"
      aria-hidden="true"
      (click)="collapse.close()"
    ></div>

    <aside
      class="sidebar-area bg-white box-shadow"
      [class.active]="collapse.collapsed()"
      [class.dark-sidebar]="theme.state().sidebarDark"
      [class.right-sidebar]="theme.state().sidebarRight"
      [class.hide-sidebar]="theme.state().sidebarHidden"
      [attr.aria-label]="'nav.primary' | translate"
    >
      <div class="logo bg-white">
        <a routerLink="/dashboard" class="logo-link d-flex align-items-center">
          <span class="logo-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M12 2 2 7l10 5 10-5-10-5Z" />
              <path d="M2 12l10 5 10-5" opacity="0.7" />
              <path d="M2 17l10 5 10-5" opacity="0.4" />
            </svg>
          </span>
          <span class="logo-text">{{ 'nav.brand' | translate }}</span>
        </a>
      </div>
      <button
        type="button"
        class="burger-menu"
        [class.active]="collapse.collapsed()"
        [attr.aria-pressed]="collapse.collapsed()"
        [attr.aria-label]="'nav.toggleSidebar' | translate"
        (click)="collapse.toggle()"
      >
        <span class="top-bar"></span>
        <span class="middle-bar"></span>
        <span class="bottom-bar"></span>
      </button>
      <div class="sidebar-scroll-area">
        <div class="sidebar-inner">
          <div class="sidebar-menu">
            <!--
              multi is required, not cosmetic: without it MatAccordion closes
              every other panel when one opens, which would fight both the
              ancestor-chain expansion and the "keep what the operator opened"
              merge below.
            -->
            <mat-accordion [displayMode]="'flat'" [multi]="true">
              @for (group of navSections(); track group.section) {
                <span class="sub-title gray-color">{{ group.section | translate }}</span>
                @for (item of group.items; track item.id) {
                  @if (item.route) {
                    <a
                      class="sidebar-menu-link"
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
                      <mat-expansion-panel-header>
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
              }
            </mat-accordion>
          </div>
        </div>
      </div>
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
              {{ child.label | translate }}
            </a>
          } @else {
            <mat-accordion [displayMode]="'flat'" [multi]="true">
              <mat-expansion-panel
                [expanded]="isOpen(child)"
                (opened)="setOpen(child, true)"
                (closed)="setOpen(child, false)"
              >
                <mat-expansion-panel-header>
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
  styles: `
    /* ngx-scrollbar replacement: plain scrolling area over the fixed logo. */
    .sidebar-scroll-area {
      height: 100vh;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    /*
     * Tagus's logo is an <img>; our brand is an inline SVG mark, sized to the
     * same 30px slot with Tagus's primary color. Gap replaces physical
     * margin-left/right so LTR and RTL keep the same icon↔wordmark spacing.
     */
    .logo-link {
      gap: 10px;
      min-width: 0;
    }

    .logo-mark {
      display: inline-grid;
      width: 30px;
      height: 30px;
      flex: 0 0 auto;
      place-items: center;
      color: var(--heraBlueColor);
      margin: 0 !important;
    }

    .logo-mark svg {
      width: 26px;
      height: 26px;
      fill: none;
      stroke: currentcolor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /*
     * Keep the wordmark on one line like English "CartJoin Admin". Arabic
     * glyphs are wider at 24px, so slightly tighten size/leading in RTL and
     * align to the writing-mode start edge (right in Arabic).
     */
    .logo-text {
      flex: 1 1 auto;
      min-width: 0;
      margin: 0 !important;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: start;
      line-height: 1.25;
    }

    :host-context([dir='rtl']) .logo-text,
    :host-context(.rtl-enabled) .logo-text {
      font-size: 20px;
      letter-spacing: 0;
    }

    .burger-menu {
      padding: 0;
      background: none;
      border: none;
      cursor: pointer;
    }

    /*
     * The drawer scrim. Inset/logical properties only, so it needs no RTL
     * mirror. One below the sidebar's z-index (222 in the ported SCSS) and
     * inert above the mobile breakpoint, where the flag means "rail".
     */
    .sidebar-scrim {
      position: fixed;
      inset: 0;
      z-index: 221;
      display: none;
      opacity: 0;
      background: var(--appScrimColor);
      transition: opacity 0.25s ease;
    }

    @media only screen and (width <= 767px) {
      .sidebar-scrim.visible {
        display: block;
        opacity: 1;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .sidebar-scrim {
        transition: none;
      }
    }
  `,
})
export class SidebarComponent {
  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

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

  constructor() {
    this.expandActiveGroup();

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.expandActiveGroup();
        this.closeMobileDrawer();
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

  /**
   * Opens the whole ancestor chain of the active route — a grandchild's route
   * must open its parent *and* its grandparent — and **merges** that chain into
   * the existing set rather than replacing it, so panels the operator opened by
   * hand survive the next navigation.
   */
  private expandActiveGroup(): void {
    const url = this.router.url;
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

    if (activeTrail.size === 0) {
      return;
    }

    this.expandedSignal.update((current) => new Set([...current, ...activeTrail]));
  }

  /**
   * Below 767px `collapse.collapsed()` means "drawer open" rather than "rail",
   * so leaving it open after a navigation buries the destination behind the
   * menu that launched it.
   */
  private closeMobileDrawer(): void {
    if (typeof window === 'undefined' || window.innerWidth > MOBILE_BREAKPOINT) {
      return;
    }
    this.collapse.close();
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
