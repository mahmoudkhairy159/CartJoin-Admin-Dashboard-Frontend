import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ColorSwatchComponent } from '@shared/components/color-swatch/color-swatch.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  PaginatorComponent,
  PaginatorPageEvent,
} from '@shared/components/paginator/paginator.component';
import { ListPageController } from '@shared/utils/list-page';
import { createColorActions } from '../../color-actions';
import { COLOR_PERMISSIONS } from '../../core.permissions';
import { Color, COLOR_FILTER_SPEC, ColorFilters } from '../../models/color.models';
import { ColorsApiService } from '../../services/colors-api.service';
import { colorFilters } from './color-list-view';

@Component({
  selector: 'app-color-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    ColorSwatchComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    PaginatorComponent,
  ],
  templateUrl: './color-list.component.html',
  styleUrl: './color-list.component.scss',
})
export class ColorListComponent {
  private readonly api = inject(ColorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly list = new ListPageController<Color, ColorFilters>(
    {
      fetch: (query) => this.api.listRecords(query),
      filters: COLOR_FILTER_SPEC,
    },
    {
      route: this.route,
      router: this.router,
      destroyRef: this.destroyRef,
      injector: this.injector,
    },
  );
  private readonly actions = createColorActions({ destroy: (id) => this.api.destroy(id) });

  readonly permissionsMap = COLOR_PERMISSIONS;
  readonly filterDefinitions = translatedComputed(() => colorFilters(this.i18n));
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, COLOR_PERMISSIONS.create)
      ? this.i18n.instant('colors.actions.create')
      : null,
  );

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  readonly isFiltered = this.list.isFiltered;

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: PaginatorPageEvent): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/colors/new']);
  }

  detailLink(row: Color): (string | number)[] {
    return ['/colors', row.id];
  }

  editLink(row: Color): (string | number)[] {
    return ['/colors', row.id, 'edit'];
  }

  confirmDelete(row: Color): void {
    this.actions.confirmDelete(row, () => this.list.reload());
  }
}
