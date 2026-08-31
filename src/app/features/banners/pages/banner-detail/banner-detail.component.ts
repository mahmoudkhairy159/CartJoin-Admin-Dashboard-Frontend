import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Banner } from '@domain/models/banner.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { BANNER_PERMISSIONS } from '../../banners.permissions';
import { BannersApiService } from '../../services/banners-api.service';
import { bannerPlacementLabels, bannerStatusLabels } from '../banner-list-view';

@Component({
  selector: 'app-banner-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, TranslatePipe, MatButtonModule, MatCardModule, ActionButtonComponent, ErrorStateComponent, HasPermissionDirective, LoadingBlockComponent, NotFoundStateComponent, StatusChipComponent],
  templateUrl: './banner-detail.component.html',
  styleUrl: './banner-detail.component.scss',
})
export class BannerDetailComponent {
  private readonly api = inject(BannersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  readonly permissionsMap = BANNER_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly banner = signal<Banner | null>(null);
  readonly placementLabels = translatedComputed(() => bannerPlacementLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => bannerStatusLabels(this.i18n));
  constructor() { this.reload(); }
  reload(): void {
    const id = numericRouteId(this.route.snapshot.paramMap.get('id'));
    if (id === null) { this.status.set('not-found'); return; }
    this.status.set('loading');
    this.api.show(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (banner) => { if (!banner) { this.status.set('not-found'); return; } this.banner.set(banner); this.status.set('ready'); },
      error: (error: ApiError) => { if (error.statusCode === 404) { this.status.set('not-found'); return; } this.errorMessage.set(error.message || 'errors.generic'); this.status.set('error'); },
    });
  }
  backToList(): void { void this.router.navigate(['/banners']); }
  editLink(row: Banner): (string | number)[] { return ['/banners', row.id, 'edit']; }
  title(row: Banner): string { return row.translations?.find((t) => t.locale === this.i18n.language())?.title ?? row.translations?.[0]?.title ?? `#${row.id}`; }
  subtitle(row: Banner): string { return row.translations?.find((t) => t.locale === this.i18n.language())?.subtitle ?? ''; }
}
