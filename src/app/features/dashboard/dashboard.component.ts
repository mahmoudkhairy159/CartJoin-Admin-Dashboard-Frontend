import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { FlatNavLink, flattenNavLinks } from '@layout/navigation/nav-tree.utils';

interface DashboardSignal {
  readonly icon: string;
  readonly label: string;
  readonly value: string;
  readonly translateValue?: boolean;
}

const QUICK_LINK_LIMIT = 8;

const SHELL_SIGNAL = { icon: 'ri-dashboard-2-line', label: 'page.dashboard.signals.shell' } as const;
const MODULES_SIGNAL = { icon: 'ri-apps-2-line', label: 'page.dashboard.signals.modules' } as const;
const GUARD_SIGNAL = { icon: 'ri-shield-check-line', label: 'page.dashboard.signals.guard' } as const;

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

  protected readonly quickLinks = computed(() =>
    flattenNavLinks(NAV_ITEMS)
      .filter((link) => link.route !== '/dashboard')
      .filter((link) => this.canSee(link))
      .slice(0, QUICK_LINK_LIMIT),
  );

  protected readonly signals = computed<readonly DashboardSignal[]>(() => [
    {
      ...SHELL_SIGNAL,
      value: 'page.dashboard.signals.ready',
      translateValue: true,
    },
    {
      ...MODULES_SIGNAL,
      value: String(this.quickLinks().length),
    },
    {
      ...GUARD_SIGNAL,
      value: 'admin-api',
    },
  ]);

  private canSee(link: FlatNavLink): boolean {
    return this.permissions.hasAny(this.session.admin()?.role ?? null, link.permission);
  }
}
