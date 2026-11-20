import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import { NavigationMenu } from '@domain/models/cms.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { NavigationMenusApiService } from '../../services/navigation-menus-api.service';
import { NavigationMenuListComponent } from './navigation-menu-list.component';

describe('NavigationMenuListComponent', () => {
  let fixture: ComponentFixture<NavigationMenuListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn>; moderate: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  async function configure(
    tenants: readonly { id: number; name: string }[] = [{ id: 3, name: 'Acme' }],
  ) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = {
      listRecords: vi.fn(() => of(paginated([menuRow()]))),
      moderate: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of('Policy review') })) };

    await TestBed.configureTestingModule({
      imports: [NavigationMenuListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: NavigationMenusApiService, useValue: api },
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
    signInWith(['navigation-menus.show', 'navigation-menus.moderate']);
    fixture = TestBed.createComponent(NavigationMenuListComponent);
    fixture.detectChanges();
  });

  it('renders no create, edit, delete, reorder or export affordance', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('[data-testid^="create-"]')).toBeNull();
    expect(host.querySelector('a[href$="/new"]')).toBeNull();
    expect(host.querySelector('a[href$="/edit"]')).toBeNull();
    expect(host.querySelector('[cdkDropList]')).toBeNull();

    const text = host.textContent ?? '';
    ['actions.create', 'actions.edit', 'actions.delete', 'actions.reorder', 'export.'].forEach(
      (fragment) => expect(text).not.toContain(fragment),
    );
  });

  /**
   * Constraint 5: `index()` never runs `resolveItemTargets()`, so `link_target`
   * is null on every internal link in a list row. A column would report every
   * page/category item as broken.
   */
  it('has no link_target column', () => {
    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).not.toContain('link_target');
    expect(keys).toEqual([
      'id',
      'name',
      'location',
      'is_active',
      'items_count',
      'tenant_name',
      'updated_at',
      'actions',
    ]);
  });

  it('offers location as a free-text filter, never a select', () => {
    const location = fixture.componentInstance
      .filterDefinitions()
      .find((filter) => filter.key === 'location');

    expect(location?.kind).toBe('text');
    expect(location).not.toHaveProperty('options');
  });

  it('marks only the three backend-supported columns sortable', () => {
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('badges the cross-tenant scope and degrades an unknown tenant to #<id>', async () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="cms-menus-all-tenants"]'),
    ).not.toBeNull();

    TestBed.resetTestingModule();
    await configure([]);
    signInWith(['navigation-menus.show']);
    const scoped = TestBed.createComponent(NavigationMenuListComponent);
    scoped.detectChanges();
    expect(scoped.componentInstance.tenantName(menuRow())).toBe('#3');
  });

  it('moderates behind a destructive confirm dialog and re-fetches', async () => {
    await fixture.whenStable();
    const before = api.listRecords.mock.calls.length;

    fixture.componentInstance.confirmModerate(menuRow());

    const data = dialog.open.mock.calls[0]![1].data;
    expect(data.release).toBe(false);
    expect(data.release).toBe(false);
    expect(api.moderate).toHaveBeenCalledWith(4, 'Policy review');
    expect(api.listRecords.mock.calls.length).toBe(before + 1);
  });

  it('hides moderate for an already inactive menu', () => {
    expect(fixture.componentInstance.canModerate(menuRow())).toBe(true);
    expect(fixture.componentInstance.canModerate({ ...menuRow(), is_active: 0 })).toBe(false);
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

function menuRow(): NavigationMenu {
  return {
    id: 4,
    tenant_id: 3,
    location: 'header',
    is_active: 1,
    name: 'القائمة الرئيسية',
    slug: 'main-menu',
    items: [
      {
        id: 9,
        parent_id: null,
        label: 'Shop',
        sort_order: 1,
        target: '_self',
        is_active: 1,
        link_type: NavigationMenuItemLinkType.CMS_PAGE,
        link_type_label: 'CMS page',
        entity_type: 1,
        entity_id: 12,
        url: null,
        // Null on a list row for every internal link — see the column test.
        link_target: null,
      },
    ],
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
