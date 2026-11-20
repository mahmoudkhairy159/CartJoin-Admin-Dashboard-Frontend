import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ContentBlockType } from '@domain/enums/content-block-type';
import { ContentBlock } from '@domain/models/cms.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ContentBlocksApiService } from '../../services/content-blocks-api.service';
import { ContentBlockListComponent } from './content-block-list.component';

describe('ContentBlockListComponent', () => {
  let fixture: ComponentFixture<ContentBlockListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn>; moderate: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  async function configure(
    tenants: readonly { id: number; name: string }[] = [{ id: 3, name: 'Acme' }],
  ) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = {
      listRecords: vi.fn(() => of(paginated([blockRow()]))),
      moderate: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of('Policy review') })) };

    await TestBed.configureTestingModule({
      imports: [ContentBlockListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ContentBlocksApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(paginated(tenants)) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    signInWith(['content-blocks.show', 'content-blocks.moderate']);
    fixture = TestBed.createComponent(ContentBlockListComponent);
    fixture.detectChanges();
  });

  it('renders no create, edit, delete, export or upload affordance', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('input[type="file"]')).toBeNull();
    expect(host.querySelector('[data-testid^="create-"]')).toBeNull();
    expect(host.querySelector('a[href$="/new"]')).toBeNull();
    expect(host.querySelector('a[href$="/edit"]')).toBeNull();

    const text = host.textContent ?? '';
    ['actions.create', 'actions.edit', 'actions.delete', 'export.'].forEach((fragment) =>
      expect(text).not.toContain(fragment),
    );
  });

  /** A block body is rich text; a table cell is the wrong place to reason about it. */
  it('does not render the block body as a column', () => {
    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).not.toContain('content');
    expect(keys).toEqual([
      'id',
      'key',
      'type',
      'is_active',
      'tenant_name',
      'updated_at',
      'actions',
    ]);
  });

  it('offers exactly the whitelisted filters', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['tenantId', 'type', 'isActive', 'dateRange']);
  });

  it('renders the type chip from the generated enum map, not the payload label', () => {
    // `type_label` on the fixture is deliberately wrong; the chip must not use it.
    expect(fixture.componentInstance.typeLabels()[ContentBlockType.HTML]).toBe(
      'cms.blocks.types.html',
    );
  });

  it('marks only the three backend-supported columns sortable', () => {
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('badges the cross-tenant scope and degrades an unknown tenant to #<id>', async () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="cms-blocks-all-tenants"]',
      ),
    ).not.toBeNull();

    TestBed.resetTestingModule();
    await configure([]);
    signInWith(['content-blocks.show']);
    const scoped = TestBed.createComponent(ContentBlockListComponent);
    scoped.detectChanges();
    expect(scoped.componentInstance.tenantName(blockRow())).toBe('#3');
  });

  it('moderates behind a destructive confirm dialog and re-fetches', async () => {
    await fixture.whenStable();
    const before = api.listRecords.mock.calls.length;

    fixture.componentInstance.confirmModerate(blockRow());

    const data = dialog.open.mock.calls[0]![1].data;
    expect(data.release).toBe(false);
    expect(data.release).toBe(false);
    expect(api.moderate).toHaveBeenCalledWith(7, 'Policy review');
    expect(api.listRecords.mock.calls.length).toBe(before + 1);
  });

  it('hides moderate for an already inactive block', () => {
    expect(fixture.componentInstance.canModerate(blockRow())).toBe(true);
    expect(fixture.componentInstance.canModerate({ ...blockRow(), is_active: 0 })).toBe(false);
  });
});

function paginated<T>(items: readonly T[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

function blockRow(): ContentBlock {
  return {
    id: 7,
    tenant_id: 3,
    key: 'homepage-hero',
    type: ContentBlockType.HTML,
    type_label: 'server-side-label',
    is_active: 1,
    content: '<section>Hero</section>',
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
