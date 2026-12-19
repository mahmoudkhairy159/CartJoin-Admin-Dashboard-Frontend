import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sort } from '@angular/material/sort';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { signInWith } from '../../../../testing/session.stub';
import { DataTableCellDirective } from './data-table-cell.directive';
import {
  DataTableActionsDirective,
  DataTableColumn,
  DataTableComponent,
  DataTableSort,
  DataTableTitleDirective,
} from './data-table.component';

interface Row {
  id: number;
  name: string;
  email: string;
}

describe('DataTableComponent', () => {
  let fixture: ComponentFixture<DataTableComponent<Row>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DataTableComponent, DataTableHostComponent, RowLinkHostComponent],
      providers: [provideNoopAnimations(), provideRouter([]), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(DataTableComponent<Row>);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('data', page);
    fixture.detectChanges();
  });

  it('uses quiet reference typography for unresolved ids on desktop and mobile', () => {
    fixture.componentRef.setInput('columns', [
      { key: 'variant_id', header: 'Variant', cell: () => '#42' },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('td.mat-column-variant_id').classList).toContain(
      'app-reference--muted',
    );
    expect(fixture.nativeElement.querySelector('.tagus-table-card-value').classList).toContain(
      'app-reference--muted',
    );
    expect(fixture.nativeElement.querySelector('td.mat-column-variant_id').classList).toContain(
      'app-order-reference',
    );
  });

  it('renders configured columns and row values', () => {
    const text = textContent();

    expect(text).toContain('Name');
    expect(text).toContain('Email');
    expect(text).toContain('Platform Admin');
    expect(text).toContain('admin@example.com');
  });

  it('applies the rowClass callback to the table row and its mobile card', () => {
    fixture.componentRef.setInput('rowClass', (row: Row) => (row.id === 1 ? 'is-flagged' : null));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('tr.mat-mdc-row.is-flagged')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.tagus-table-card.is-flagged')).not.toBeNull();
  });

  it('right-aligns columns declared with align=end, header and cells alike', () => {
    fixture.componentRef.setInput('columns', [
      { key: 'id', header: 'ID', align: 'end' as const },
      ...columns,
    ]);
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('th.mat-column-id');
    const cell = fixture.nativeElement.querySelector('td.mat-column-id');
    expect(header.classList).toContain('app-datatable__cell--end');
    expect(cell.classList).toContain('app-datatable__cell--end');
  });

  it('keeps monetary and document reference roles consistent on desktop and mobile', () => {
    fixture.componentRef.setInput('columns', [
      { key: 'grand_total', header: 'Total', cell: () => '100.25' },
      { key: 'order_number', header: 'Order', cell: () => 'ORD-12' },
      { key: 'count', header: 'Count', cell: () => 12, align: 'end' },
    ]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('th.mat-column-grand_total.app-datatable__cell--end')).not.toBeNull();
    expect(host.querySelector('td.mat-column-grand_total.app-money')?.textContent).toContain(
      '100.25',
    );
    expect(host.querySelector('td.mat-column-order_number.app-order-reference')).not.toBeNull();
    expect(host.querySelector('td.mat-column-count.app-money')).toBeNull();
    expect(host.querySelector('.tagus-table-card-value.app-money')?.textContent).toContain(
      '100.25',
    );
    expect(
      host.querySelector('.tagus-table-card-value.app-order-reference')?.textContent,
    ).toContain('ORD-12');
  });

  it('uses compact cell spacing without sticky column overlays when requested', () => {
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.tagus-mat-table--compact')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('th.mat-mdc-table-sticky, td.mat-mdc-table-sticky'),
    ).toBeNull();
  });

  it('names the table for screen readers and scopes its header cells', () => {
    fixture.componentRef.setInput('tableLabel', 'Administrators');
    fixture.detectChanges();

    const table = fixture.nativeElement.querySelector('table[mat-table]');
    expect(table.getAttribute('aria-label')).toBe('Administrators');
    const headers = table.querySelectorAll('th[mat-header-cell]');
    expect(headers.length).toBeGreaterThan(0);
    headers.forEach((header: Element) => expect(header.getAttribute('scope')).toBe('col'));
  });

  it('renders the Tagus table chrome without its own card when nothing is projected', () => {
    expect(fixture.nativeElement.querySelector('.tagus-mat-table table[mat-table]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('mat-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('mat-card-header')).toBeNull();
  });

  it('renders the projected header title and actions inside the Tagus card header', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.querySelector('mat-card.tagus-card')).not.toBeNull();
    const header = hostFixture.nativeElement.querySelector('mat-card-header');
    expect(header).not.toBeNull();
    expect(header.textContent).toContain('Host table title');
    expect(header.textContent).toContain('Export');
    expect(header.querySelector('h5 h2, h5 h3, h5 h5')).toBeNull();
    expect(
      hostFixture.nativeElement.querySelector('.tagus-mat-table table[mat-table]'),
    ).not.toBeNull();
  });

  it('re-emits server-side page and page-size changes from the shared paginator', () => {
    const events: { page: number; per_page: number }[] = [];
    fixture.componentInstance.pageChange.subscribe((event) => events.push(event));

    const paginator = fixture.debugElement.query(By.directive(PaginatorComponent))
      .componentInstance as PaginatorComponent<Row>;
    paginator.onPage({ pageIndex: 1, pageSize: 25, length: 50 });

    expect(events).toEqual([{ page: 2, per_page: 25 }]);
  });

  it('renders an unpaginated row set without a pager when `rows` is supplied', () => {
    fixture.componentRef.setInput('data', null);
    fixture.componentRef.setInput('rows', [
      { id: 7, name: 'Line one', email: 'one@example.com' },
      { id: 8, name: 'Line two', email: 'two@example.com' },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('tr[mat-row]').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.tagus-table-card').length).toBe(2);
    expect(fixture.debugElement.query(By.directive(PaginatorComponent))).toBeNull();
    expect(textContent()).toContain('Line two');
  });

  it('renders a stacked-card layout for the mobile breakpoint', () => {
    const cards = fixture.nativeElement.querySelectorAll('.tagus-table-card');

    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Platform Admin');
    expect(cards[0].textContent).toContain('admin@example.com');
  });

  it('renders custom markup for a templated column', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    const customCells = hostFixture.nativeElement.querySelectorAll('.custom-name');

    expect(customCells.length).toBe(2);
    expect(customCells[0].textContent).toContain('Profile: Platform Admin');
  });

  it('keeps rendering text cell values for non-templated columns', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.textContent).toContain('Email: admin@example.com');
  });

  it('renders templated and text cells in the stacked-card layout', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    const card = hostFixture.nativeElement.querySelector('.tagus-table-card');

    expect(card.querySelector('.custom-name')?.textContent).toContain('Profile: Platform Admin');
    expect(card.textContent).toContain('Email: admin@example.com');
  });

  it('renders sort headers only for the declared sortable columns', () => {
    fixture.componentRef.setInput('sortableColumns', ['name']);
    fixture.detectChanges();

    const headers = Array.from(fixture.nativeElement.querySelectorAll('th')) as HTMLElement[];
    // Enabled sort headers expose their container as a button and show the
    // arrow; disabled ones render as plain column headers.
    const nameHeader = headers.find((th) => th.textContent?.includes('Name'));
    const emailHeader = headers.find((th) => th.textContent?.includes('Email'));

    expect(nameHeader?.querySelector('.mat-sort-header-container')?.getAttribute('role')).toBe(
      'button',
    );
    expect(
      nameHeader
        ?.querySelector('.mat-sort-header-container')
        ?.querySelector('.mat-sort-header-arrow'),
    ).not.toBeNull();
    expect(
      emailHeader?.querySelector('.mat-sort-header-container')?.getAttribute('role'),
    ).toBeNull();
    expect(
      emailHeader
        ?.querySelector('.mat-sort-header-container')
        ?.querySelector('.mat-sort-header-arrow'),
    ).toBeNull();
  });

  it('maps Material sort events to server-side sort state, emitting null when cleared', () => {
    const events: (DataTableSort | null)[] = [];
    fixture.componentInstance.sortChange.subscribe((event) => events.push(event));

    fixture.componentInstance.onSort({ active: 'name', direction: 'asc' } as Sort);
    fixture.componentInstance.onSort({ active: 'name', direction: 'desc' } as Sort);
    fixture.componentInstance.onSort({ active: 'name', direction: '' } as Sort);

    expect(events).toEqual([
      { field: 'name', direction: 'asc' },
      { field: 'name', direction: 'desc' },
      null,
    ]);
  });

  it('reflects the sort input as the active Material sort', () => {
    fixture.componentRef.setInput('sortableColumns', ['name']);
    fixture.componentRef.setInput('sort', { field: 'name', direction: 'desc' });
    fixture.detectChanges();

    expect(fixture.componentInstance.matSortDirection()).toBe('desc');
  });

  it('keeps data rows stable on initial load and subsequent pages', () => {
    expect(fixture.nativeElement.querySelector('.app-stagger-in')).toBeNull();
    fixture.componentRef.setInput('data', {
      ...page,
      items: [{ id: 2, name: 'Second Page', email: 'second@example.com' }],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Second Page');
    expect(fixture.nativeElement.querySelector('.app-stagger-in')).toBeNull();
  });

  describe('rowLink', () => {
    it('marks a row as a link target only when rowLink returns commands for it', () => {
      fixture.componentRef.setInput('rowLink', (row: Row) =>
        row.id === 1 ? ['/admins', row.id] : null,
      );
      fixture.detectChanges();

      const row = fixture.nativeElement.querySelector('tr[mat-row]') as HTMLElement;
      expect(row.classList).toContain('app-datatable__row--link');
      expect(row.getAttribute('role')).toBe('link');
      expect(row.getAttribute('tabindex')).toBe('0');
      const card = fixture.nativeElement.querySelector('.tagus-table-card') as HTMLElement;
      expect(card.classList).toContain('app-datatable__row--link');

      fixture.componentRef.setInput('rowLink', () => null);
      fixture.detectChanges();
      expect(row.classList).not.toContain('app-datatable__row--link');
      expect(row.getAttribute('role')).toBeNull();
    });

    it('navigates to the returned commands when the row itself is clicked', () => {
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      fixture.componentRef.setInput('rowLink', (row: Row) => ['/admins', row.id]);
      fixture.detectChanges();

      (fixture.nativeElement.querySelector('td.mat-column-name') as HTMLElement).click();

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/admins', 1]);
    });

    it('leaves a click on a nested button to that control instead of navigating', () => {
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const hostFixture = TestBed.createComponent(RowLinkHostComponent);
      hostFixture.detectChanges();

      const button = hostFixture.nativeElement.querySelector('button.row-action') as HTMLElement;
      button.click();

      expect(hostFixture.componentInstance.clicked).toBe(1);
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  /**
   * A column that declares `reference` has its cell — templated or not —
   * wrapped in `app-entity-link`, which renders the `<a routerLink>`. The
   * anchor therefore belongs to the *table*, not to the feature's cell
   * template, in both the desktop `<td>` and the mobile card outlet.
   */
  describe('referenced columns', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [ReferencedCellHostComponent, ReferencedNameHostComponent, MediaCellHostComponent],
        providers: [provideNoopAnimations(), provideRouter([]), provideTranslateStub()],
      }).compileComponents();
      signInWith(['orders.show', 'tenants.show']);
    });

    it('emits exactly one anchor per referenced cell, in both layouts', () => {
      const hostFixture = TestBed.createComponent(ReferencedCellHostComponent);
      hostFixture.detectChanges();
      const host = hostFixture.nativeElement as HTMLElement;

      for (const scope of ['td.mat-column-name', '.tagus-table-card']) {
        const cell = host.querySelector(scope);
        expect(cell, scope).not.toBeNull();
        const anchor = cell!.querySelector('a');
        expect(anchor, scope).not.toBeNull();
        expect(anchor!.getAttribute('href'), scope).toBe('/orders/1');
        // The projected template renders *inside* that anchor.
        expect(anchor!.querySelector('.referenced-name')?.textContent).toContain('Platform Admin');
        // …and must not add one of its own.
        expect(anchor!.querySelector('a'), scope).toBeNull();
      }
    });

    it('keeps referenced media cells in document direction, media first, in both layouts', async () => {
      const hostFixture = TestBed.createComponent(MediaCellHostComponent);
      hostFixture.detectChanges();
      await hostFixture.whenStable();
      hostFixture.detectChanges();
      const host = hostFixture.nativeElement as HTMLElement;

      for (const scope of ['td.mat-column-name', '.tagus-table-card']) {
        const label = host.querySelector(`${scope} .app-entity-link__label`);
        expect(label, scope).not.toBeNull();
        // A Latin name must not turn the whole avatar row LTR inside RTL pages.
        expect(label!.hasAttribute('dir'), scope).toBe(false);
        const row = label!.querySelector('.app-media-cell')!;
        expect(row.firstElementChild?.classList.contains('app-media-cell__media'), scope).toBe(
          true,
        );
        expect(row.querySelector('.app-media-cell__name')?.getAttribute('dir'), scope).toBe('auto');
      }
    });

    it('drops the anchor entirely when the reference id is null', () => {
      const hostFixture = TestBed.createComponent(ReferencedCellHostComponent);
      hostFixture.componentInstance.referenceId = null;
      hostFixture.detectChanges();
      const cell = (hostFixture.nativeElement as HTMLElement).querySelector('td.mat-column-name');

      expect(cell!.querySelector('a')).toBeNull();
      // The content survives — a missing target must not blank the cell.
      expect(cell!.textContent).toContain('Platform Admin');
    });

    it('renders the shared readable name label for columns declaring referenceName', () => {
      const hostFixture = TestBed.createComponent(ReferencedNameHostComponent);
      hostFixture.componentInstance.name = 'Acme Corp';
      hostFixture.detectChanges();
      const cell = (hostFixture.nativeElement as HTMLElement).querySelector('td.mat-column-name');

      const anchor = cell!.querySelector('a');
      expect(anchor, 'anchor').not.toBeNull();
      expect(anchor!.getAttribute('href')).toBe('/tenants/7');
      expect(anchor!.textContent).toContain('Acme Corp');
      expect(anchor!.textContent).not.toContain('#7');
      expect(anchor!.querySelector('.app-entity-label__id')).toBeNull();
    });

    it('falls back to the muted #id alone when referenceName returns null', () => {
      const hostFixture = TestBed.createComponent(ReferencedNameHostComponent);
      hostFixture.componentInstance.name = null;
      hostFixture.detectChanges();
      const anchor = (hostFixture.nativeElement as HTMLElement).querySelector(
        'td.mat-column-name a',
      );

      expect(anchor!.textContent?.trim()).toBe('#7');
    });

    it('keeps plain cell text for referenced columns without referenceName', () => {
      const hostFixture = TestBed.createComponent(ReferencedNameHostComponent);
      hostFixture.componentInstance.withReferenceName = false;
      hostFixture.detectChanges();
      const cell = (hostFixture.nativeElement as HTMLElement).querySelector('td.mat-column-name');

      expect(cell!.textContent).toContain('Platform Admin');
      expect(cell!.querySelector('.app-entity-label__id')).toBeNull();
    });
  });
});

/**
 * Repo-wide regression guard for the contract above.
 *
 * `DataTableComponent` wraps a referenced column's cell in an anchor, so a cell
 * template that also emits one produces `<a><a>` — invalid HTML, and forbidden
 * by CLAUDE.md's "never nest anchors" rule. Orders, Payments and Refunds all
 * shipped with it; this scan is what stops the fourth one.
 *
 * Uses the same `import.meta.glob` raw-source trick as the i18n catalogue spec.
 */
describe('data-table cell templates', () => {
  const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.html'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;

  const KEY_PATTERN = /\bkey:\s*'([^']+)'/;

  /** `src/app/features/<name>/…` — keys like `name` recur across features. */
  function featureOf(path: string): string {
    const parts = path.split('/');
    const index = parts.indexOf('features');
    return index >= 0 ? (parts[index + 1] ?? path) : parts.slice(0, -1).join('/');
  }

  it('never nests an anchor inside a cell the table already wraps in one', () => {
    const referenced = new Map<string, Set<string>>();
    for (const [path, source] of Object.entries(sources)) {
      if (!path.endsWith('.ts') || path.endsWith('.spec.ts')) continue;
      for (const match of source.matchAll(/reference:\s*\(row\)\s*=>/g)) {
        const index = match.index ?? 0;
        // The sibling `key:` sits in the same object literal, either side of it.
        const key =
          source.slice(index, index + 400).match(KEY_PATTERN) ??
          source.slice(Math.max(0, index - 400), index).match(KEY_PATTERN);
        if (!key) continue;
        const feature = featureOf(path);
        referenced.set(feature, (referenced.get(feature) ?? new Set()).add(key[1]!));
      }
    }

    const nested: string[] = [];
    for (const [path, source] of Object.entries(sources)) {
      if (!path.endsWith('.html')) continue;
      const keys = referenced.get(featureOf(path));
      if (!keys) continue;
      for (const match of source.matchAll(
        /<ng-template\s+appDataTableCell="([^"]+)"[\s\S]*?<\/ng-template>/g,
      )) {
        if (!keys.has(match[1]!) || !/<a[\s>]/.test(match[0])) continue;
        nested.push(`${path} → appDataTableCell="${match[1]}"`);
      }
    }

    expect(nested).toEqual([]);
  });
});

const columns: readonly DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'email', header: 'Email' },
];

const page: Paginated<Row> = {
  items: [{ id: 1, name: 'Platform Admin', email: 'admin@example.com' }],
  pagination: { total: 1, per_page: 10, current_page: 1, last_page: 1, from: 1, to: 1 },
};

@Component({
  standalone: true,
  imports: [
    DataTableComponent,
    DataTableCellDirective,
    DataTableTitleDirective,
    DataTableActionsDirective,
  ],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage">
      <h2 appDataTableTitle>Host table title</h2>
      <button appDataTableActions type="button">Export</button>
      <ng-template appDataTableCell="name" let-row>
        <strong class="custom-name">Profile: {{ row.name }}</strong>
      </ng-template>
    </app-data-table>
  `,
})
class DataTableHostComponent {
  readonly hostColumns: readonly DataTableColumn<Row>[] = [
    { key: 'name', header: 'Name' },
    { key: 'email', header: 'Email', cell: (row) => `Email: ${row.email}` },
  ];
  readonly hostPage = page;
}

/**
 * A referenced column whose cell template is deliberately anchor-free — the
 * shape every feature must use, since the table supplies the anchor itself.
 */
@Component({
  standalone: true,
  imports: [DataTableComponent, DataTableCellDirective],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage">
      <ng-template appDataTableCell="name" let-row>
        <bdi class="referenced-name">{{ row.name }}</bdi>
      </ng-template>
    </app-data-table>
  `,
})
class ReferencedCellHostComponent {
  /** Mutated by a test before the first `detectChanges()` to cover a null target. */
  referenceId: number | null = 1;
  readonly hostPage = page;
  /** Stable identity — the closure reads `referenceId`, so the array never churns. */
  readonly hostColumns: readonly DataTableColumn<Row>[] = [
    {
      reference: () => ({ type: 'order' as const, id: this.referenceId }),
      key: 'name',
      header: 'Name',
    },
  ];
}

/**
 * A referenced column declaring `referenceName` — the no-projection shape the
 * name+ID refactor pushes features toward: the table supplies both the anchor
 * and the shared two-tone label.
 */
@Component({
  standalone: true,
  imports: [DataTableComponent],
  template: `<app-data-table [columns]="hostColumns" [data]="hostPage" />`,
})
class ReferencedNameHostComponent {
  name: string | null = 'Acme Corp';
  withReferenceName = true;
  readonly hostPage = page;
  /** A getter: tests flip `withReferenceName` before the first render. */
  get hostColumns(): readonly DataTableColumn<Row>[] {
    const base = {
      reference: () => ({ type: 'tenant' as const, id: 7 }),
      key: 'name',
      header: 'Name',
    };
    return this.withReferenceName
      ? [{ ...base, referenceName: () => this.name }]
      : [base as DataTableColumn<Row>];
  }
}

/** A linkable row whose cell carries its own button — the row action-menu shape. */
@Component({
  standalone: true,
  imports: [DataTableComponent, DataTableCellDirective],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage" [rowLink]="rowLinkFor">
      <ng-template appDataTableCell="email" let-row>
        <button class="row-action" type="button" (click)="clicked = clicked + 1">Act</button>
      </ng-template>
    </app-data-table>
  `,
})
class RowLinkHostComponent {
  clicked = 0;
  readonly hostPage = page;
  readonly hostColumns = columns;
  readonly rowLinkFor = (row: Row): (string | number)[] => ['/admins', row.id];
}

function textContent(): string {
  return document.body.textContent ?? '';
}

/** A referenced identity column rendering the shared avatar + name media cell. */
@Component({
  standalone: true,
  imports: [DataTableComponent, DataTableCellDirective, UserInfoComponent],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage">
      <ng-template appDataTableCell="name" let-row>
        <app-user-info [name]="row.name" [subtitle]="row.email" />
      </ng-template>
    </app-data-table>
  `,
})
class MediaCellHostComponent {
  readonly hostPage = page;
  readonly hostColumns: readonly DataTableColumn<Row>[] = [
    { reference: (row) => ({ type: 'tenant' as const, id: row.id }), key: 'name', header: 'Name' },
  ];
}
