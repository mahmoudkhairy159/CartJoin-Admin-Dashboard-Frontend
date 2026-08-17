import { Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { ThemeService } from '@core/preferences/theme.service';
import { NAV_ITEMS } from '@layout/navigation/nav.config';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  template: `
    <aside
      class="app-sidebar"
      [class.app-sidebar--dark]="theme.state().sidebarDark"
      [attr.aria-label]="'nav.primary' | translate"
    >
      <a class="sidebar-brand" routerLink="/dashboard">
        <span class="sidebar-brand__mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M12 2 2 7l10 5 10-5-10-5Z" />
            <path d="M2 12l10 5 10-5" opacity="0.7" />
            <path d="M2 17l10 5 10-5" opacity="0.4" />
          </svg>
        </span>
        <span>{{ 'nav.brand' | translate }}</span>
      </a>
      <nav>
        @for (item of visibleItems(); track item.label) {
          @if (item.route) {
            <a
              class="app-sidebar__link"
              [routerLink]="item.route"
              routerLinkActive="is-active"
              [routerLinkActiveOptions]="{ exact: true }"
              #active="routerLinkActive"
              [attr.aria-current]="active.isActive ? 'page' : null"
            >
              <i [class]="item.icon" aria-hidden="true"></i>
              <span>{{ item.label | translate }}</span>
            </a>
          } @else {
            <section class="sidebar-group">
              <h3>{{ item.label | translate }}</h3>
              @for (child of item.children; track child.label) {
                <a
                  class="app-sidebar__link"
                  [routerLink]="child.route"
                  routerLinkActive="is-active"
                  [routerLinkActiveOptions]="{ exact: true }"
                  #childActive="routerLinkActive"
                  [attr.aria-current]="childActive.isActive ? 'page' : null"
                >
                  <i [class]="child.icon" aria-hidden="true"></i>
                  <span>{{ child.label | translate }}</span>
                </a>
              }
            </section>
          }
        }
      </nav>
    </aside>
  `,
  styles: `
    /*
     * Ported from Tagus's '.sidebar-area': a fixed 260px panel whose outer edge
     * is rounded and shadowed, with the brand pinned above an independently
     * scrolling menu. Tagus rounds '0 10px 10px 0' and mirrors it for RTL; the
     * logical radius properties below cover both directions in one rule.
     */
    aside {
      position: fixed;
      inset-block: 0;
      inset-inline-start: 0;
      z-index: 222;
      width: var(--app-sidebar-width);
      overflow: hidden;
      background: var(--app-color-surface);
      border-start-end-radius: var(--app-radius-shell);
      border-end-end-radius: var(--app-radius-shell);
      box-shadow: var(--app-shadow-shell);
      transition:
        width 0.3s ease,
        transform 0.3s ease;
    }

    :host-context(.dashboard-layout--right) aside {
      inset-inline: auto 0;
      border-radius: 0;
      border-start-start-radius: var(--app-radius-shell);
      border-end-start-radius: var(--app-radius-shell);
    }

    :host-context(.dashboard-layout--hidden) aside {
      width: var(--app-sidebar-width-collapsed);
    }

    .app-sidebar--dark {
      background: #0d1015;
      color: #eef4fa;
    }

    /* Tagus pins the logo over the scroll area with 20px/15px padding. */
    .sidebar-brand {
      position: absolute;
      inset-block-start: 0;
      inset-inline: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      height: 81px;
      padding: 20px 15px;
      background: inherit;
      color: var(--app-color-text);
      font-size: 1.5rem;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
      overflow: hidden;
    }

    .app-sidebar--dark .sidebar-brand {
      color: #eef4fa;
    }

    .sidebar-brand__mark {
      display: inline-grid;
      width: 2.25rem;
      height: 2.25rem;
      flex: 0 0 auto;
      place-items: center;
      margin-inline-end: 10px;
      border-radius: var(--app-radius-md);
      color: var(--app-color-primary-contrast);
      background: var(--app-color-primary);
    }

    .sidebar-brand__mark svg {
      width: 1.25rem;
      height: 1.25rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    :host-context(.dashboard-layout--hidden) .sidebar-brand {
      justify-content: center;
      padding-inline: 0;
    }

    :host-context(.dashboard-layout--hidden) .sidebar-brand__mark {
      margin-inline-end: 0;
    }

    nav {
      display: block;
      height: 100vh;
      padding: 100px 15px 20px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .sidebar-group {
      display: grid;
      gap: 2px;
    }

    /* Tagus's '.sub-title': uppercase, 14px, with a 12px dash to its left. */
    h3 {
      position: relative;
      margin: 20px 0 10px;
      padding-inline-start: 20px;
      color: var(--app-color-muted);
      font-size: 0.875rem;
      font-weight: 400;
      text-transform: uppercase;
    }

    h3::before {
      content: '';
      position: absolute;
      inset-block-start: 50%;
      inset-inline-start: 0;
      width: 12px;
      height: 1px;
      background: #a6acbe;
      transform: translateY(-50%);
    }

    .app-sidebar__link {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 14px 15px;
      border-radius: 5px;
      color: inherit;
      font-size: 0.875rem;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      transition: 0.3s;
    }

    .app-sidebar__link i {
      flex: 0 0 auto;
      font-size: 1.25rem;
      line-height: 1;
    }

    .app-sidebar__link:hover,
    .is-active {
      background: var(--app-color-primary);
      color: var(--app-color-primary-contrast);
    }

    /* Collapsed rail: icons only, centred, labels and group headings dropped. */
    :host-context(.dashboard-layout--hidden) nav {
      padding-inline: 12px;
    }

    :host-context(.dashboard-layout--hidden) .app-sidebar__link {
      justify-content: center;
      padding-inline: 0;
    }

    :host-context(.dashboard-layout--hidden) .app-sidebar__link span,
    :host-context(.dashboard-layout--hidden) h3,
    :host-context(.dashboard-layout--hidden) .sidebar-brand > span:not(.sidebar-brand__mark) {
      display: none;
    }

    /* Tagus takes the sidebar off-canvas below 1200px. */
    @media (max-width: 1199px) {
      aside {
        transform: translateX(-100%);
      }

      :host-context([dir='rtl']) aside,
      :host-context(.dashboard-layout--right) aside {
        transform: translateX(100%);
      }

      :host-context([dir='rtl']).dashboard-layout--right aside {
        transform: translateX(-100%);
      }
    }
  `,
})
export class SidebarComponent {
  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly theme = inject(ThemeService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly visibleItems = computed(() => this.items().flatMap((item) => this.filterItem(item)));

  private filterItem(item: NavItem): readonly NavItem[] {
    const role = this.session.admin()?.role ?? null;

    if (item.children?.length) {
      const children = item.children.flatMap((child) => this.filterItem(child));
      return children.length ? [{ ...item, children }] : [];
    }

    return this.permissions.hasAny(role, item.permission) ? [item] : [];
  }
}
