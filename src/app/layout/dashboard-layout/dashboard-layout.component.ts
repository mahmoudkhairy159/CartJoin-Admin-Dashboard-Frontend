import { MatDialog } from '@angular/material/dialog';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { AppPaginatorIntl } from '@core/i18n/app-paginator-intl';
import { MenuDialogFocusService } from '@core/a11y/menu-dialog-focus.service';
import { RouteFocusService } from '@core/a11y/route-focus.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { FooterComponent } from '@layout/footer/footer.component';
import { HeaderComponent } from '@layout/header/header.component';
import { PageHeaderComponent } from '@layout/page-header/page-header.component';
import { SidebarComponent } from '@layout/sidebar/sidebar.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

@Component({
  selector: 'app-dashboard-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  providers: [MatDialog, { provide: MatPaginatorIntl, useClass: AppPaginatorIntl }],
  imports: [
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    FooterComponent,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <a
      class="skip-link"
      href="#app-main-content"
      [attr.inert]="collapse.drawerOpen() ? '' : null"
      >{{ 'actions.skipToContent' | translate }}</a
    >
    <div>
      <app-sidebar />
      <div
        class="main-content d-flex flex-column"
        [class.active]="collapse.collapsed()"
        [attr.inert]="collapse.drawerOpen() ? '' : null"
      >
        <app-header />
        <main
          id="app-main-content"
          tabindex="-1"
          class="flex-grow-1"
          [class.is-lang-switching]="i18n.switching()"
          [attr.aria-busy]="i18n.switching() ? 'true' : null"
          [attr.inert]="i18n.switching() ? '' : null"
        >
          <app-page-header />
          <router-outlet />
        </main>
        <app-footer />
      </div>
    </div>
    <div class="cdk-visually-hidden" aria-live="polite" aria-atomic="true">
      {{ routeFocus.announcement() }}
    </div>
  `,
  styles: `
    @use '../../../styles/cartjoin-tokens' as cj;

    :host {
      --dashboard-sidebar-width: 240px;
      --dashboard-sidebar-rail-width: 60px;
      --dashboard-inline-inset: var(--appSpace6);

      @include cj.cj-up(2xl) {
        --dashboard-sidebar-width: 300px;
      }

      @include cj.cj-down(md) {
        --dashboard-inline-inset: var(--appSpace4);
      }
    }

    /* Language switch in flight (I18nService.switching): the content dims and
       stops taking input until the new catalogue and refetched data land.
       The header stays live so the busy language control remains visible. */
    #app-main-content {
      min-block-size: 100svh;
      transition: opacity var(--cj-duration-fast) ease;
    }

    #app-main-content.is-lang-switching {
      opacity: 0.5;
      pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
      #app-main-content {
        transition: none;
      }
    }

    /*
     * Ported from Tagus's root app.scss: the shell is a padded content column
     * beside a fixed sidebar; the burger collapse (".active"), right-sidebar and
     * hide-sidebar states change its inline padding only. Logical properties
     * replace Tagus's mirrored RTL copy with these single rules.
     */
    .skip-link {
      position: fixed;
      inset-block-start: -100vh;
      inset-inline-start: 25px;
      z-index: 9999;
      padding: 12px 20px;
      color: var(--blackColor);
      background: var(--whiteColor);
      border-radius: var(--cj-radius-sm);
      text-decoration: none;
    }

    .skip-link:focus-visible {
      inset-block-start: 20px;
    }

    .main-content {
      overflow: hidden;
      min-height: 100dvh;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
      padding: {
        block-start: 114px;
        inline-start: calc(var(--dashboard-sidebar-width) + var(--dashboard-inline-inset));
        inline-end: var(--dashboard-inline-inset);
      }

      &.active {
        padding-inline-start: calc(
          var(--dashboard-sidebar-rail-width) + var(--dashboard-inline-inset)
        );
      }
    }

    /* The sidebar is an off-canvas drawer below xl; the content fills the viewport. */
    @include cj.cj-down(xl) {
      .main-content,
      .main-content.active {
        padding-inline: var(--dashboard-inline-inset);
      }
    }

    @include cj.cj-down(md) {
      .main-content {
        padding-block-start: 145px;
      }
    }
  `,
})
export class DashboardLayoutComponent {
  readonly i18n = inject(I18nService);
  readonly routeFocus = inject(RouteFocusService);

  constructor() {
    inject(MenuDialogFocusService);
    this.routeFocus.start();
  }

  readonly collapse = inject(SidebarCollapseService);
}
