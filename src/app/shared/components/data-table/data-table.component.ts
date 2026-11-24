import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  inject,
  input,
  output,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';

import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { DataTableCellContext, DataTableCellDirective } from './data-table-cell.directive';

export interface DataTableColumn<T extends object> {
  reference?: (row: T) => EntityReference;
  /**
   * Readable display name for the linked reference — the shared name+ID
   * treatment (`Acme Corp · #42`, muted `#42` fallback). Declare it instead
   * of projecting a raw-`#id` cell template; return `null` when the payload
   * genuinely carries no name and `undefined` only when the column opts out
   * (projected cell template or plain cell text still apply).
   */
  referenceName?: (row: T) => string | null | undefined;
  key: string;
  header: string;
  cell?: (row: T) => string | number | null | undefined;
  /** Align to a logical edge. Action columns default to the trailing edge. */
  align?: 'start' | 'end';
}

/** Descendants whose own click must win over the row-level navigation. */
const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [role="button"], [role="menuitem"], ' +
  '[mat-menu-trigger], .mat-mdc-menu-trigger, mat-checkbox, mat-slide-toggle, app-entity-link, .mat-mdc-select';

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
    CdkScrollable,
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
          <div class="app-datatable__title app-card-heading">
            <ng-content select="[appDataTableTitle]" />
          </div>
          <div class="d-flex tagus-card-header-actions">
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
      <div cdkScrollable class="mat-elevation-z8 tagus-mat-table" [class.tagus-mat-table--compact]="compact()">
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
            <ng-container [matColumnDef]="column.key">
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
                [class.app-datatable__cell--end]="isEndAligned(column)"
              >
                {{ column.header }}
              </th>
              <td
                mat-cell
                [class.app-money]="isMoneyColumn(column)"
                [class.app-order-reference]="isReferenceColumn(column)"
                [class.app-reference--muted]="isIdFallback(column, row)"
                *matCellDef="let row"
                [class.app-datatable__cell--end]="isEndAligned(column)"
              >
                @if (wrappedReference(column, row); as reference) {
                  <app-entity-link
                    [type]="reference.type"
                    [id]="reference.id"
                    [name]="referenceName(column, row)"
                  >
                    @if (cellTemplate(column); as template) {
                      <ng-container
                        [ngTemplateOutlet]="template"
                        [ngTemplateOutletContext]="cellContext(row, column)"
                      />
                    } @else {
                      <bdi dir="auto">{{ value(row, column) }}</bdi>
                    }
                  </app-entity-link>
                } @else {
                  @if (cellTemplate(column); as template) {
                    <ng-container
                      [ngTemplateOutlet]="template"
                      [ngTemplateOutletContext]="cellContext(row, column)"
                    />
                  } @else {
                    <bdi dir="auto">{{ value(row, column) }}</bdi>
                  }
                }
              </td>
            </ng-container>
          }

          <tr mat-header-row *matHeaderRowDef="columnKeys()"></tr>
          <tr
            mat-row
            *matRowDef="let row; columns: columnKeys()"
            [class]="rowClassFor(row)"
            [class.app-datatable__row--link]="hasRowLink(row)"
            [attr.tabindex]="hasRowLink(row) ? 0 : null"
            [attr.role]="hasRowLink(row) ? 'link' : null"
            (click)="openRow(row, $event)"
            (keydown.enter)="openRow(row, $event)"
          ></tr>
        </table>

        <!-- Below Tagus's mobile breakpoint the rows collapse into stacked
             cards (global .tagus-table-cards styles in styles/_tables.scss). -->
        <div class="tagus-table-cards">
          @for (row of items(); track trackRow($index, row)) {
            <article
              class="tagus-table-card"
              [class]="'tagus-table-card ' + rowClassFor(row)"
              [class.app-datatable__row--link]="hasRowLink(row)"
              [attr.tabindex]="hasRowLink(row) ? 0 : null"
              [attr.role]="hasRowLink(row) ? 'link' : null"
              (click)="openRow(row, $event)"
              (keydown.enter)="openRow(row, $event)"
            >
              @for (column of columns(); track column.key) {
                <div [class.app-datatable__mobile-actions]="column.key === 'actions'">
                  <span class="tagus-table-card-label">{{ column.header }}</span>
                  <span
                    class="tagus-table-card-value"
                    [class.app-money]="isMoneyColumn(column)"
                    [class.app-order-reference]="isReferenceColumn(column)"
                    [class.app-reference--muted]="isIdFallback(column, row)"
                  >
                    @if (wrappedReference(column, row); as reference) {
                      <app-entity-link
                        [type]="reference.type"
                        [id]="reference.id"
                        [name]="referenceName(column, row)"
                      >
                        @if (cellTemplate(column); as template) {
                          <ng-container
                            [ngTemplateOutlet]="template"
                            [ngTemplateOutletContext]="cellContext(row, column)"
                          />
                        } @else {
                          <bdi dir="auto">{{ value(row, column) }}</bdi>
                        }
                      </app-entity-link>
                    } @else {
                      @if (cellTemplate(column); as template) {
                        <ng-container
                          [ngTemplateOutlet]="template"
                          [ngTemplateOutletContext]="cellContext(row, column)"
                        />
                      } @else {
                        <bdi dir="auto">{{ value(row, column) }}</bdi>
                      }
                    }
                  </span>
                </div>
              }
            </article>
          }
        </div>

        @if (hasPager()) {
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
    @use '../../../../styles/cartjoin-tokens' as cj;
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

    .tagus-mat-table--compact th,
    .tagus-mat-table--compact td {
      padding-inline: 12px !important;
    }

    table[mat-table] {
      width: 100%;
    }

    .tagus-table-cards {
      display: none;
    }

    @include cj.cj-down(md) {
      table[mat-table] {
        display: none;
      }

      .tagus-table-cards {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        padding: var(--appSpace4);
      }

      .app-datatable__mobile-actions:has(.tagus-table-card-value :is(a, button, [role='button'])) {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--appSpace2);
        padding-block-start: var(--appSpace2);
        border-block-start: 1px solid var(--appHairlineColor);

        .tagus-table-card-label {
          margin-block-end: 0;
        }

        .tagus-table-card-value {
          display: flex;
          flex: 1 1 auto;
          flex-wrap: wrap;
          align-items: center;
          justify-content: flex-end;
          gap: var(--appSpace2);
        }
      }
    }
  `,
})
export class DataTableComponent<T extends object> {
  readonly showPaginator = input(true);
  readonly columns = input.required<readonly DataTableColumn<T>[]>();
  readonly data = input<Paginated<T> | null>(null);
  /**
   * A complete, unpaginated row set — the line items, payments, events or
   * notes a show resource embeds in full. Renders the same Tagus chrome,
   * mobile card collapse and entity links as a paged list, without a pager.
   * Mutually exclusive with `data`; never hand a partial API page here.
   */
  readonly rows = input<readonly T[] | null>(null);
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50]);
  /** Reduces horizontal cell padding for dense, wide result sets. */
  readonly compact = input(false);
  /** Accessible name for the table; screen readers announce it on focus. */
  readonly tableLabel = input<string>('');
  /**
   * Optional per-row class (e.g. a divergent/negative highlight), applied to
   * the table row and its stacked mobile card alike.
   */
  readonly rowClass = input<((row: T) => string | null | undefined) | null>(null);
  /**
   * Optional per-row destination. When it returns a router command array the
   * whole row (and its stacked mobile card) becomes a pointer target: hover
   * tints it, click or Enter navigates there. Clicks that land on a nested
   * link, button, form control or menu trigger are left to that control, so
   * inline entity links and the row action menu keep working. Return `null`
   * for rows the current admin may not open (e.g. no `show` permission).
   */
  readonly rowLink = input<((row: T) => readonly (string | number)[] | null | undefined) | null>(
    null,
  );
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

  readonly items = computed(() => this.rows() ?? this.data()?.items ?? []);
  readonly hasPager = computed(
    () => this.showPaginator() && this.rows() === null && this.data() !== null,
  );
  readonly columnKeys = computed(() => this.columns().map((column) => column.key));
  private readonly cellDefinitionsByKey = computed(
    () =>
      new Map(
        this.cellTemplates().map((cellTemplate) => [
          cellTemplate.columnKey(),
          cellTemplate,
        ]),
      ),
  );
  readonly hasHeader = computed(
    () => this.titleSlots().length > 0 || this.actionSlots().length > 0,
  );

  private readonly router = inject(Router);

  isEndAligned(column: DataTableColumn<T>): boolean {
    return (
      column.align === 'end' ||
      this.isMoneyColumn(column) ||
      (column.align === undefined && column.key === 'actions')
    );
  }

  hasRowLink(row: T): boolean {
    return !!this.rowLink()?.(row);
  }

  /** Navigates to the row's destination unless the event targets a nested control. */
  openRow(row: T, event: Event): void {
    const commands = this.rowLink()?.(row);
    if (!commands) {
      return;
    }
    const target = event.target as HTMLElement | null;
    const rowElement = event.currentTarget as HTMLElement | null;
    if (target && rowElement && target !== rowElement) {
      const control = target.closest(INTERACTIVE_SELECTOR);
      if (control && rowElement.contains(control)) {
        return;
      }
    }
    // Text selection inside a cell must not be hijacked into a navigation.
    if (event.type === 'click' && (document.getSelection()?.toString() ?? '') !== '') {
      return;
    }
    if (event instanceof MouseEvent && (event.ctrlKey || event.metaKey)) {
      window.open(this.router.serializeUrl(this.router.createUrlTree([...commands])), '_blank');
      return;
    }
    event.preventDefault();
    void this.router.navigate([...commands]);
  }

  onSort(sort: Sort): void {
    if (!sort.direction) {
      this.sortChange.emit(null);
      return;
    }

    this.sortChange.emit({ field: sort.active, direction: sort.direction });
  }

  /** Presentation roles shared by the existing desktop and mobile columns. */
  isMoneyColumn(column: DataTableColumn<T>): boolean {
    return /^(?:amount|price|balance|revenue|subtotal|(?:\w+_)?(?:amount|price|balance)|(?:grand|line|tax|shipping|discount)_total)$/.test(
      column.key,
    );
  }

  isReferenceColumn(column: DataTableColumn<T>): boolean {
    return (
      !!column.reference ||
      /^(?:id|\w+_id|(?:order|invoice|settlement|payout|return|refund|tracking)_number|(?:transaction|transfer)_reference)$/.test(
        column.key,
      )
    );
  }

  isIdFallback(column: DataTableColumn<T>, row: T): boolean {
    return /^#\d+$/.test(String(this.value(row, column)).trim());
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

  /**
   * `undefined` keeps whatever the column already renders (projected template
   * or cell text); `null` flips the wrapping entity-link to the shared muted
   * `#id` fallback when the payload has no display name.
   */
  referenceName(column: DataTableColumn<T>, row: T): string | null | undefined {
    if (column.referenceName) return column.referenceName(row) ?? null;
    if (this.cellTemplate(column)) return undefined;
    const reference = column.reference?.(row);
    const value = String(this.value(row, column)).trim();
    return reference?.id != null &&
      (!value || value === String(reference.id) || value === `#${reference.id}`)
      ? null
      : undefined;
  }

  cellTemplate(column: DataTableColumn<T>): TemplateRef<DataTableCellContext> | null {
    return this.cellDefinitionsByKey().get(column.key)?.template ?? null;
  }

  wrappedReference(column: DataTableColumn<T>, row: T): EntityReference | null | undefined {
    return this.cellDefinitionsByKey().get(column.key)?.managesReference()
      ? null
      : column.reference?.(row);
  }

  cellContext(row: T, column: DataTableColumn<T>): DataTableCellContext<T> {
    return { $implicit: row, row, reference: column.reference?.(row) };
  }

  rowClassFor(row: T): string {
    return this.rowClass()?.(row) ?? '';
  }

  trackRow(index: number, row: T): unknown {
    return readProperty(row, 'id') ?? index;
  }
}

function readProperty<T extends object>(row: T, key: string): string | number | null | undefined {
  const value = (row as Record<string, unknown>)[key];
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}
