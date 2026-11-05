import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ColorSwatchComponent } from '@shared/components/color-swatch/color-swatch.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { createColorActions } from '../../color-actions';
import { COLOR_PERMISSIONS } from '../../core.permissions';
import { Color, ColorTranslationRow } from '../../models/color.models';
import { ColorsApiService } from '../../services/colors-api.service';

interface ColorTranslationDisplay {
  locale: string;
  title: string | null;
}

@Component({
  selector: 'app-color-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    ColorSwatchComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    HasPermissionDirective,
    InfoCardComponent,
  ],
  templateUrl: './color-detail.component.html',
})
export class ColorDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly api = inject(ColorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly actions = createColorActions({ destroy: (id) => this.api.destroy(id) });

  readonly permissions = COLOR_PERMISSIONS;

  private readonly detail = createDetailPage<Color>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // Pre-controller behavior: a failed refresh replaces the visible record
    // with the error state instead of keeping stale content.
    errorReplacesContent: true,
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly translations = computed<readonly ColorTranslationDisplay[]>(() => {
    const current = this.record();
    if (!current) {
      return [];
    }
    const translations = current.translations;
    if (Array.isArray(translations)) {
      return translations.map((entry: ColorTranslationRow) => ({
        locale: entry.locale,
        title: entry.title,
      }));
    }
    return Object.entries(translations ?? {}).map(([locale, entry]) => ({
      locale,
      title: entry?.title ?? null,
    }));
  });

  backToList(): void {
    void this.router.navigate(['/colors']);
  }

  editLink(record: Color): (string | number)[] {
    return ['/colors', record.id, 'edit'];
  }

  confirmDelete(record: Color): void {
    this.actions.confirmDelete(record, () => this.backToList());
  }

  localeLabel(locale: string): string {
    return this.i18n.instant(`colors.form.locales.${locale}`);
  }
}
