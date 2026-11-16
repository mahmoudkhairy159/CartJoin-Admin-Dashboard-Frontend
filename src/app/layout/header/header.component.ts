import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { NavItem } from '@core/models/nav-item.model';
import { ThemeService } from '@core/preferences/theme.service';
import { CustomizerTriggerComponent } from '@layout/customizer/customizer-trigger.component';
import { NavSearchComponent } from '@layout/nav-search/nav-search.component';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { NotificationBellComponent } from '@layout/notification-bell/notification-bell.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';
import { TenantScopePickerComponent } from '@layout/tenant-scope-picker/tenant-scope-picker.component';
import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';
import { personInitials } from '@shared/utils/person-initials';

/**
 * Tagus `common/header/header.component.html` — burger, apps launcher, search
 * pill, circular icon buttons and compact profile trigger. Demo
 * photography, flag assets and fake email/notification rows are not ported;
 * the dropdown chrome is Tagus's `.menu-dropdown`, filled with real routes or
 * an empty state. Dark mode uses Tagus's `component-dark-theme` class on the
 * header itself (`body.dark-theme` still drives the rest of the app).
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    MatMenuModule,
    MatButtonModule,
    RouterLink,
    TranslatePipe,
    LanguageSwitcherComponent,
    NavSearchComponent,
    NotificationBellComponent,
    TenantScopePickerComponent,
    CustomizerTriggerComponent,
  ],
  template: `
    <header
      class="header-area bg-white border-bottom-radius box-shadow"
      [class.active]="collapse.collapsed()"
      [class.right-sidebar]="theme.state().sidebarRight"
      [class.hide-sidebar]="theme.state().sidebarHidden"
      [class.dark-header]="theme.state().headerDark"
      [class.component-dark-theme]="theme.state().appearance === 'dark'"
      [class.card-borderd-theme]="theme.state().cardBorder"
      [class.card-border-radius]="!theme.state().cardRounded"
      [class.rtl-enabled]="i18n.direction() === 'rtl'"
    >
      <div class="header-toolbar">
        <div class="header-left-side d-flex align-items-center">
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

          <button
            type="button"
            mat-icon-button
            class="menu-btn rounded-circle p-0 border-none position-relative"
            [matMenuTriggerFor]="appsMenu"
            [attr.aria-label]="'nav.apps' | translate"
          >
            <i class="ri-apps-2-line" aria-hidden="true"></i>
          </button>
          <mat-menu class="apps-launcher" #appsMenu="matMenu" xPosition="after">
            <div class="apps-launcher__search">
              <input
                #appSearch
                type="search"
                autocomplete="off"
                [value]="appQuery()"
                [placeholder]="'nav.searchPlaceholder' | translate"
                [attr.aria-label]="'nav.searchPlaceholder' | translate"
                (click)="$event.stopPropagation()"
                (keydown)="onAppSearchKeydown($event)"
                (input)="appQuery.set(appSearch.value)"
              />
            </div>
            <div class="apps-launcher__body">
              @for (group of appGroups(); track group.label) {
                <p class="apps-launcher__group">{{ group.label | translate }}</p>
                @for (item of group.items; track item.route) {
                  <a mat-menu-item [routerLink]="item.route" [title]="item.label | translate">
                    <i [class]="item.icon" aria-hidden="true"></i>
                    <span>{{ item.label | translate }}</span>
                  </a>
                }
              }
              @if (appGroups().length === 0) {
                <p class="apps-launcher__group">{{ 'nav.searchEmpty' | translate }}</p>
              }
            </div>
          </mat-menu>

          <!-- Tagus's search box, wired as a jump-to-page control (no global
               search endpoint exists on the admin guard). -->
          <app-nav-search />
        </div>

        <ul class="header-right-side d-flex align-items-center mt-0 mb-0">
          <li>
            <app-language-switcher variant="menu" />
          </li>

          <li>
            <!--
              Was a hardcoded empty Tagus demo dropdown; now the real
              /me/notifications bell, fed by the polling NotificationTransport.
            -->
            <app-notification-bell />
          </li>

          <li>
            <button
              type="button"
              mat-icon-button
              class="btn p-0 border-none rounded-circle position-relative"
              (click)="theme.toggleAppearance()"
              [attr.aria-label]="
                (theme.state().appearance === 'dark' ? 'appearance.useLight' : 'appearance.useDark')
                  | translate
              "
            >
              <i
                [class]="theme.state().appearance === 'dark' ? 'ri-sun-line' : 'ri-moon-line'"
                aria-hidden="true"
              ></i>
            </button>
          </li>

          <li><app-customizer-trigger /></li>

          <li class="header-tenant-scope">
            <app-tenant-scope-picker />
          </li>

          <li>
            <button
              type="button"
              class="profile-btn main-color border-none position-relative"
              [title]="displayName()"
              [matMenuTriggerFor]="profileMenu"
              [attr.aria-label]="'nav.account' | translate"
            >
              <span class="profile-avatar rounded-circle" aria-hidden="true">
                @if (imageUrl(); as url) {
                  <img [src]="url" alt="" />
                } @else {
                  {{ initials() }}
                }
              </span>
              <span class="profile-copy">
                <bdi class="profile-name fw-semibold">{{ displayName() }}</bdi>
                <bdi class="profile-role">{{ roleName() }}</bdi>
              </span>
              <i class="ri-arrow-down-s-line profile-chevron" aria-hidden="true"></i>
            </button>

            <mat-menu #profileMenu="matMenu" class="profile-menu-dropdown" xPosition="before">
              <ul class="m-0">
                <li>
                  <a routerLink="/profile">
                    <i class="ri-user-3-line" aria-hidden="true"></i>
                    {{ 'profile.title' | translate }}
                  </a>
                </li>
                <li>
                  <a routerLink="/profile/change-password">
                    <i class="ri-lock-line" aria-hidden="true"></i>
                    {{ 'profile.changePassword.title' | translate }}
                  </a>
                </li>
                <li>
                  <a routerLink="/profile/devices">
                    <i class="ri-settings-3-line" aria-hidden="true"></i>
                    {{ 'profile.devices.title' | translate }}
                  </a>
                </li>
                <li>
                  <a routerLink="/auth/logout">
                    <i class="ri-shut-down-line" aria-hidden="true"></i>
                    {{ 'auth.logout' | translate }}
                  </a>
                </li>
              </ul>
            </mat-menu>
          </li>
        </ul>
      </div>
    </header>
  `,
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);
  readonly i18n = inject(I18nService);
  readonly session = inject(SessionStore);

  private readonly permissions = inject(PermissionService);
  readonly displayName = computed(() => this.session.admin()?.name ?? '');
  readonly imageUrl = computed(() => this.session.admin()?.image_url ?? null);
  readonly roleName = computed(() => this.session.admin()?.role?.name ?? '');

  readonly appShortcuts = computed(() => {
    const role = this.session.admin()?.role ?? null;
    return flattenNav(NAV_ITEMS).filter(
      (item) => item.route !== undefined && this.permissions.hasAny(role, item.permission),
    );
  });

  readonly appQuery = signal('');
  readonly appGroups = computed(() => {
    this.i18n.catalogueVersion();
    const query = this.appQuery().trim().toLocaleLowerCase();
    const groups = new Map<string, NavItem[]>();
    for (const item of this.appShortcuts()) {
      if (query && !this.i18n.instant(item.label).toLocaleLowerCase().includes(query)) continue;
      const section = item.section ?? 'nav.sections.overview';
      groups.set(section, [...(groups.get(section) ?? []), item]);
    }
    return Array.from(groups, ([label, items]) => ({ label, items }));
  });

  onAppSearchKeydown(event: KeyboardEvent): void {
    if (!['ArrowDown', 'ArrowUp', 'Escape', 'Tab'].includes(event.key)) event.stopPropagation();
  }

  readonly initials = computed(() => personInitials(this.displayName()));
}

function flattenNav(items: readonly NavItem[]): readonly NavItem[] {
  return items.flatMap((item) =>
    item.children?.length
      ? flattenNav(
          item.children.map((child) => ({ ...child, section: child.section ?? item.section })),
        )
      : [item],
  );
}
