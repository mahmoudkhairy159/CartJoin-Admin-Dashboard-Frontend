import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { NAV_ITEMS } from '@layout/navigation/nav.config';

interface DashboardLink {
  readonly label: string;
  readonly icon: string;
  readonly route: string;
  readonly section: string;
}

interface DashboardSignal {
  readonly icon: string;
  readonly label: string;
  readonly value: string;
  readonly translateValue?: boolean;
}

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterLink, MatCardModule, TranslatePipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  protected readonly quickLinks = computed<readonly DashboardLink[]>(() =>
    flattenLinks(NAV_ITEMS)
      .filter((link) => link.route !== '/dashboard')
      .filter((link) => this.permissions.hasAny(this.session.admin()?.role ?? null, link.permission))
      .slice(0, 8)
      .map(({ label, icon, route, section }) => ({ label, icon, route, section })),
  );

  protected readonly signals = computed<readonly DashboardSignal[]>(() => [
    {
      icon: 'ri-dashboard-2-line',
      label: 'page.dashboard.signals.shell',
      value: 'page.dashboard.signals.ready',
      translateValue: true,
    },
    {
      icon: 'ri-apps-2-line',
      label: 'page.dashboard.signals.modules',
      value: String(this.quickLinks().length),
    },
    {
      icon: 'ri-shield-check-line',
      label: 'page.dashboard.signals.guard',
      value: 'admin-api',
    },
  ]);
}

interface FlatNavItem extends NavItem {
  readonly route: string;
  readonly section: string;
}

function flattenLinks(items: readonly NavItem[], section = 'nav.sections.main'): readonly FlatNavItem[] {
  return items.flatMap((item) => {
    const itemSection = item.section ?? section;
    if (item.route) {
      return [{ ...item, route: item.route, section: itemSection }];
    }
    return item.children ? flattenLinks(item.children, itemSection) : [];
  });
}
