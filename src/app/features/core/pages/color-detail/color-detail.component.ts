import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ColorSwatchComponent } from '@shared/components/color-swatch/color-swatch.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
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
  private readonly reloadRequest = new Subject<void>();
  private readonly actions = createColorActions({ destroy: (id) => this.api.destroy(id) });

  readonly permissions = COLOR_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Color | null>(null);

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

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.record.set(null);
            return EMPTY;
          }
          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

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

  private load(id: number) {
    const refreshing = this.record()?.id === id;
    if (refreshing) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.show(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
      finalize(() => this.refreshing.set(false)),
    );
  }
}
