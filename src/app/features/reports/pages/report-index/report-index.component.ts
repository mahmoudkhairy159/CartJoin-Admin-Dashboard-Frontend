import { AlertComponent } from '@shared/components/alert/alert.component';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { REPORT_TYPES, ReportType } from '../../reports.types';

interface ReportTile {
  type: ReportType;
  icon: string;
  title: string;
  description: string;
}

/** Remix icons chosen per report subject; purely presentational. */
const REPORT_ICONS: Readonly<Record<ReportType, string>> = {
  revenue: 'ri-money-dollar-circle-line',
  orders: 'ri-shopping-bag-3-line',
  inventory: 'ri-archive-line',
  coupons: 'ri-coupon-3-line',
  payments: 'ri-bank-card-line',
  shipping: 'ri-truck-line',
  products: 'ri-price-tag-3-line',
  users: 'ri-group-line',
  refunds: 'ri-refund-2-line',
  profit: 'ri-line-chart-line',
};

/**
 * The report hub: the ten fixed types from
 * `ReportsServiceProvider::register()`, rendered as a Tagus card grid.
 *
 * The list is hard-coded from the union because the backend has no
 * "list available reports" route and no enum to generate from — a type that is
 * not in the union cannot be reached, which is what keeps an unknown type from
 * silently rendering the same `available:false` body a real ungenerated report
 * returns.
 *
 * The tiles are **not** gated individually: a single `reports.show` grant covers
 * all ten, and the route already checks it.
 */
@Component({
  selector: 'app-report-index',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AlertComponent, RouterLink, TranslatePipe, EntityCardComponent],
  templateUrl: './report-index.component.html',
  styleUrl: './report-index.component.scss',
})
export class ReportIndexComponent {
  private readonly i18n = inject(I18nService);

  readonly tiles = translatedComputed<readonly ReportTile[]>(() =>
    REPORT_TYPES.map((type) => ({
      type,
      icon: REPORT_ICONS[type],
      title: this.i18n.instant(`reports.types.${type}.title`),
      description: this.i18n.instant(`reports.types.${type}.description`),
    })),
  );
}
