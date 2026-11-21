import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
import { SyncExportButtonApi } from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { syncExportButtonApi } from '@shared/utils/crud-adapters';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  SUPPORT_TICKET_FILTER_SPEC,
  SUPPORT_TICKET_PAGE_SIZE,
  SUPPORT_TICKET_PAGE_SIZE_OPTIONS,
  SUPPORT_TICKET_SORTABLE_COLUMNS,
  SupportTicketFilters,
  SupportTicketListQuery,
} from '../../models/support-ticket-filters.model';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import {
  supportTicketAssigneeLabel,
  supportTicketCreatorLabel,
  supportTicketPriorityLabels,
  supportTicketPriorityVariant,
  supportTicketStatusLabels,
  supportTicketStatusVariant,
  supportTicketTenantLabel,
} from '../../support-ticket-display.util';
import { supportTicketColumns, supportTicketFilters } from '../support-ticket-list-view';

/**
 * Cross-tenant support-ticket triage.
 *
 * Read-plus-one-write by contract: the only mutation the backend exposes is the
 * per-ticket moderation update, which lives inline on the detail screen — so
 * this page has no create button, no row menu, no bulk action and no delete.
 *
 * Two contract details shape the table:
 *
 * - `sortableColumns` is the backend's own three-key allowlist, so **no** sort
 *   affordance appears on `status` or `priority` (Constraint 3);
 * - the owning-tenant cell always renders a value, because `tenant_id` is
 *   nullable and "no tenant" is a real state (Constraint 2).
 */
@Component({
  selector: 'app-support-ticket-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    HasPermissionDirective,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  templateUrl: './support-ticket-list.component.html',
  styleUrl: './support-ticket-list.component.scss',
})
export class SupportTicketListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(SupportTicketsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = SUPPORT_TICKET_PERMISSIONS;
  readonly pageSizeOptions = SUPPORT_TICKET_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = SUPPORT_TICKET_PAGE_SIZE;
  /** `id`/`created_at`/`updated_at` only — never `status` or `priority`. */
  readonly sortableColumns: readonly string[] = SUPPORT_TICKET_SORTABLE_COLUMNS;

  private list!: ListPageController<SupportTicket, SupportTicketFilters>;

  /**
   * Synchronous export (C4 pattern B), re-sending the **currently active**
   * filters — the server keeps none of the list's state, so anything omitted
   * widens the file (Constraint 11). The filter getter is read at click time.
   */
  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.query());

  ngOnInit(): void {
    this.list = new ListPageController<SupportTicket, SupportTicketFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: SupportTicketListQuery) => this.api.listRecords(query),
        filters: SUPPORT_TICKET_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get query() {
    return this.list.query;
  }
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
  get isFiltered() {
    return this.list.isFiltered;
  }
  get sortState() {
    return this.list.sortState;
  }

  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));

  readonly columns = translatedComputed(() =>
    supportTicketColumns({
      i18n: this.i18n,
      locale: this.locale,
      tenantName: (id: number) => this.tenantLookup.nameFor(id),
    }),
  );

  /** Controls whose key a parent scope pins are hidden — they cannot change it. */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return supportTicketFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter narrows the view (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  readonly statusVariant = supportTicketStatusVariant;
  readonly priorityVariant = supportTicketPriorityVariant;

  tenantLabel(row: SupportTicket): string {
    return supportTicketTenantLabel(row, this.i18n, (id) => this.tenantLookup.nameFor(id));
  }

  /** Never `creator.name` — the union may be a stub or absent (Constraint 5). */
  creatorLabel(row: SupportTicket): string {
    return supportTicketCreatorLabel(row.creator, this.i18n);
  }

  assigneeLabel(row: SupportTicket): string {
    return supportTicketAssigneeLabel(row, this.i18n);
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  /** Whole-row destination for the shared data table; mirrors the row's View link. */
  readonly rowLinkFor = (row: SupportTicket): (string | number)[] => this.detailLink(row);

  detailLink(row: SupportTicket): (string | number)[] {
    return ['/support-tickets', row.id];
  }
}
