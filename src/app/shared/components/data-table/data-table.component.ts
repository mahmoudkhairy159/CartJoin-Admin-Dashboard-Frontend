import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  input,
  output,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';

import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { DataTableCellContext, DataTableCellDirective } from './data-table-cell.directive';

export interface DataTableColumn<T extends object> {
  reference?: (row: T) => EntityReference;
  key: string;
  header: string;
  cell?: (row: T) => string | number | null | undefined;
  /** Right-align the column; numerics scan better against a shared edge. */
  align?: 'start' | 'end';
  /** Keep a utility/action column visible while wide tables scroll. */
  stickyEnd?: boolean;
}

export interface DataTablePageEvent {
  page: number;
  per_page: number;
}

/** Server-side sort state, mirrored from/to the URL query. */
export interface DataTableSort {
  field: string;
  direction: 'asc' | 'desc';
}

/**
 * Marks projected content as the table card's header title
 * (Tagus `mat-card-header` > `h5`), e.g.
 * `<h2 appDataTableTitle>Admins</h2>`. The header renders only when a title
 * or actions are projected.
 */
@Directive({
  selector: '[appDataTableTitle]',
  standalone: true,
})
export class DataTableTitleDirective {}

/** Marks projected content as the table card's header actions (right side). */
@Directive({
  selector: '[appDataTableActions]',
  standalone: true,
})
export class DataTableActionsDirective {}

@Component({
  selector: 'app-data-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    EntityLinkComponent,
    MatCardModule,
    MatSortModule,
    MatTableModule,
    PaginatorComponent,
  ],
  template: `
    <!-- recent-orders pattern: a projected title/actions slot renders the
         Tagus card header around the table chrome. -->
    @if (hasHeader()) {
      <mat-card class="tagus-card">
        <mat-card-header>
          <h5 class="mb-0"><ng-content select="[appDataTableTitle]" /></h5>
          <div class="d-flex align-items-center">
            <ng-content select="[appDataTableActions]" />
          </div>
        </mat-card-header>

        <mat-card-content>
          <ng-container [ngTemplateOutlet]="tableChrome" />
        </mat-card-content>
      </mat-card>
    } @else {
      <!-- dt-tasks pattern: the chrome alone, for hosts that already supply
           their own Tagus card and header around the table. -->
      <ng-container [ngTemplateOutlet]="tableChrome" />
    }

    <ng-template #tableChrome>
      <div class="mat-elevation-z8 tagus-mat-table">
        <table
          mat-table
          matSort
          [attr.aria-label]="tableLabel() || null"
          [dataSource]="items()"
          [matSortActive]="sort()?.field ?? ''"
          [matSortDirection]="matSortDirection()"
          (matSortChange)="onSort($event)"
        >
          @for (column of columns(); track column.key) {
            <ng-container [matColumnDef]="column.key" [stickyEnd]="column.stickyEnd === true">
              <!--
                Always a sort header, disabled for non-sortable columns: the
                header cells render in the table's row outlet, whose views do
                not re-create when an @if branch input flips after first
                render, so two separate th templates would go stale.
                mat-sort-header announces sort state via aria-sort.
              -->
              <th
                mat-header-cell
                *matHeaderCellDef
                mat-sort-header
                scope="col"
                [disabled]="!isSortable(column)"
                [class.app-datatable__cell--end]="column.align === 'end'"
                [class.app-datatable__cell--sticky-end]="column.stickyEnd === true"
              >
                {{ column.header }}
              </th>
              <td
                mat-cell
                *matCellDef="let row"
                [class.app-datatable__cell--end]="column.align === 'end'"
                [class.app-datatable__cell--sticky-end]="column.stickyEnd === true"
              >
                @if (column.reference?.(row); as reference) {
                  <app-entity-link [type]="reference.type" [id]="reference.id">
                    @if (cellTemplate(column); as template) {
                      <ng-container
                        [ngTemplateOutlet]="template"
                        [ngTemplateOutletContext]="cellContext(row)"
                      />
                    } @else {
                      {{ value(row, column) }}
                    }
                  </app-entity-link>
                } @else {
                  @if (cellTemplate(column); as template) {
                    <ng-container
                      [ngTemplateOutlet]="template"
                      [ngTemplateOutletContext]="cellContext(row)"
                    />
                  } @else {
                    {{ value(row, column) }}
                  }
                }
              </td>
            </ng-container>
          }

          <tr mat-header-row *matHeaderRowDef="columnKeys()"></tr>
          <tr mat-row *matRowDef="let row; columns: columnKeys()"></tr>
        </table>

        <!-- Below Tagus's mobile breakpoint the rows collapse into stacked
             cards (global .tagus-table-cards styles in styles/_tables.scss). -->
        <div class="tagus-table-cards">
          @for (row of items(); track trackRow($index, row)) {
            <article class="tagus-table-card">
              @for (column of columns(); track column.key) {
                <div>
                  <span class="tagus-table-card-label">{{ column.header }}</span>
                  <span class="tagus-table-card-value">
                    @if (column.reference?.(row); as reference) {
                      <app-entity-link [type]="reference.type" [id]="reference.id">
                        @if (cellTemplate(column); as template) {
                          <ng-container
                            [ngTemplateOutlet]="template"
                            [ngTemplateOutletContext]="cellContext(row)"
                          />
                        } @else {
                          {{ value(row, column) }}
                        }
                      </app-entity-link>
                    } @else {
                      @if (cellTemplate(column); as template) {
                        <ng-container
                          [ngTemplateOutlet]="template"
                          [ngTemplateOutletContext]="cellContext(row)"
                        />
                      } @else {
                        {{ value(row, column) }}
                      }
                    }
                  </span>
                </div>
              }
            </article>
          }
        </div>

        @if (showPaginator()) {
          <app-paginator
            [data]="data()"
            [pageSizeOptions]="pageSizeOptions()"
            (pageChange)="pageChange.emit($event)"
          />
        }
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: 100%;
      min-width: 0;
    }

    /*
     * Horizontal scroll container at EVERY width. Tagus only scoped this to
     * its media queries (<1400px); on wide viewports a nowrap table with many
     * columns overflowed the card and the page itself. Keeping it at all
     * widths preserves Tagus's in-card scrolling behavior everywhere.
     */
    .tagus-mat-table {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    th.app-datatable__cell--sticky-end {
      background-color: #f7faff;
      box-shadow: -8px 0 14px -14px rgba(18, 25, 38, 0.55);
    }

    td.app-datatable__cell--sticky-end {
      background-color: var(--whiteColor);
      box-shadow: -8px 0 14px -14px rgba(18, 25, 38, 0.55);
    }

    :host-context(.dark-theme) th.app-datatable__cell--sticky-end {
      background-color: #1d2024;
    }

    :host-context(.dark-theme) td.app-datatable__cell--sticky-end {
      background-color: #14171c;
    }

    table[mat-table] {
      width: 100%;
    }

    .tagus-table-cards {
      display: none;
    }

    @media (max-width: 767px) {
      table[mat-table] {
        display: none;
      }

      .tagus-table-cards {
        display: grid;
        padding: 15px;
      }
    }
  `,
})
export class DataTableComponent<T extends object> {
  readonly showPaginator = input(true);
  readonly columns = input.required<readonly DataTableColumn<T>[]>();
  readonly data = input<Paginated<T> | null>(null);
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50]);
  /** Accessible name for the table; screen readers announce it on focus. */
  readonly tableLabel = input<string>('');
  /** Column keys rendered with a `mat-sort-header` (server-side sorting). */
  readonly sortableColumns = input<readonly string[]>([]);
  /** Current sort state, restored from the URL query by the host list page. */
  readonly sort = input<DataTableSort | null>(null);
  readonly pageChange = output<DataTablePageEvent>();
  /**
   * Emits the chosen sort, or `null` when the user cleared it (a third click
   * on the header arrow). The host reflects it into its list query.
   */
  readonly sortChange = output<DataTableSort | null>();
  readonly cellTemplates = contentChildren(DataTableCellDirective);
  private readonly titleSlots = contentChildren(DataTableTitleDirective);
  private readonly actionSlots = contentChildren(DataTableActionsDirective);

  readonly items = computed(() => this.data()?.items ?? []);
  readonly columnKeys = computed(() => this.columns().map((column) => column.key));
  readonly cellTemplatesByKey = computed(
    () =>
      new Map(
        this.cellTemplates().map((cellTemplate) => [
          cellTemplate.columnKey(),
          cellTemplate.template,
        ]),
      ),
  );
  readonly hasHeader = computed(
    () => this.titleSlots().length > 0 || this.actionSlots().length > 0,
  );

  onSort(sort: Sort): void {
    if (!sort.direction) {
      this.sortChange.emit(null);
      return;
    }

    this.sortChange.emit({ field: sort.active, direction: sort.direction });
  }

  isSortable(column: DataTableColumn<T>): boolean {
    return this.sortableColumns().includes(column.key);
  }

  matSortDirection(): SortDirection {
    return this.sort()?.direction ?? '';
  }

  value(row: T, column: DataTableColumn<T>): string | number {
    const rawValue = column.cell ? column.cell(row) : readProperty(row, column.key);
    return rawValue ?? '';
  }

  cellTemplate(column: DataTableColumn<T>): TemplateRef<DataTableCellContext> | null {
    return this.cellTemplatesByKey().get(column.key) ?? null;
  }

  cellContext(row: T): DataTableCellContext<T> {
    return { $implicit: row, row };
  }

  trackRow(index: number, row: T): unknown {
    return readProperty(row, 'id') ?? index;
  }
}

function readProperty<T extends object>(row: T, key: string): string | number | null | undefined {
  const value = (row as Record<string, unknown>)[key];
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}
