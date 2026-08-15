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
      <a class="sidebar-brand" routerLink="/dashboard">{{ 'nav.brand' | translate }}</a>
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
                <a class="app-sidebar__link" [routerLink]="child.route">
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
    :host {
      display: block;
      min-height: 100vh;
    }

    aside {
      position: sticky;
      top: 0;
      display: grid;
      align-content: start;
      gap: var(--app-space-5);
      min-height: 100vh;
      padding: var(--app-space-4);
    }

    .sidebar-brand {
      display: flex;
      min-height: 3rem;
      align-items: center;
      color: var(--app-color-primary);
      font-weight: 800;
      text-decoration: none;
    }

    nav,
    .sidebar-group {
      display: grid;
      gap: var(--app-space-2);
    }

    h3 {
      margin: var(--app-space-3) var(--app-space-4) var(--app-space-1);
      color: var(--app-color-muted);
      font-size: 0.75rem;
      text-transform: uppercase;
    }

    .is-active {
      background: color-mix(in srgb, var(--app-color-primary) 12%, transparent);
      color: var(--app-color-primary);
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
