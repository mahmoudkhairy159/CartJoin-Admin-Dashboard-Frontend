import { NavItem } from '@core/models/nav-item.model';

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: 'dashboard.show',
  },
] as const;
