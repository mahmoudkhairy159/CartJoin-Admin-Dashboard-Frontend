import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage } from '@domain/models/cms.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CmsPagesApiService } from '../../services/cms-pages-api.service';
import { CmsPageListComponent } from './cms-page-list.component';

describe('CmsPageListComponent', () => {
  let fixture: ComponentFixture<CmsPageListComponent>;
  let api: {
    listRecords: ReturnType<typeof vi.fn>;
    moderate: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let confirmed: boolean;

  async function configure(
    rows: readonly CmsPage[] = [pageRow()],
    tenants = [{ id: 3, name: 'Acme' }],
  ) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = {
      listRecords: vi.fn(() => of(paginated(rows))),
      // Message-only endpoint: the observable emits `undefined`.
      moderate: vi.fn(() => of(undefined)),
    };
    dialog = {
      open: vi.fn(() => ({ afterClosed: () => of(confirmed ? 'Policy review' : undefined) })),
    };

    await TestBed.configureTestingModule({
      imports: [CmsPageListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CmsPagesApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(paginated(tenants)) },
        },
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
    confirmed = true;
    await configure();
    signInWith(['cms-pages.show', 'cms-pages.moderate']);
    fixture = TestBed.createComponent(CmsPageListComponent);
    fixture.detectChanges();
  });

  it('requests the list from the URL query', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /**
   * The regression guard this feature exists to protect: the route file
   * declares nine read-or-moderate routes and the ACL six read/moderate keys.
   * If a create button, an edit link, a delete action or an export ever appears
   * here, it is bound to an endpoint that does not exist.
   */
  it('renders no create, edit, delete, export or import affordance', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('app-import-dialog')).toBeNull();
    expect(host.querySelector('[data-testid^="create-"]')).toBeNull();
    expect(host.querySelector('a[href$="/new"]')).toBeNull();
    expect(host.querySelector('a[href$="/edit"]')).toBeNull();

    const text = host.textContent ?? '';
    ['actions.create', 'actions.edit', 'actions.delete', 'actions.publish', 'export.'].forEach(
      (fragment) => expect(text).not.toContain(fragment),
    );
  });

  it('marks only the three backend-supported columns sortable', () => {
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    const sortOptions = fixture.componentInstance.sortDefinition().options.map((o) => o.value);
    expect(sortOptions).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('offers exactly the whitelisted filters', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['tenantId', 'status', 'dateRange']);
  });

  it('badges the cross-tenant scope while no tenant filter is set', () => {
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="cms-pages-all-tenants"]'),
    ).not.toBeNull();
  });

  it('degrades the owning-tenant column to #<id> when the dropdown has no name', async () => {
    TestBed.resetTestingModule();
    // No tenants in the dropdown projection — Constraint 6's failure mode.
    await configure([pageRow()], []);
    signInWith(['cms-pages.show']);
    const scoped = TestBed.createComponent(CmsPageListComponent);
    scoped.detectChanges();

    expect(scoped.componentInstance.tenantName(pageRow())).toBe('#3');
  });

  describe('moderate', () => {
    it('goes through a destructive confirm dialog and then re-fetches', async () => {
      await fixture.whenStable();
      const before = api.listRecords.mock.calls.length;

      fixture.componentInstance.confirmModerate(pageRow());

      expect(dialog.open).toHaveBeenCalled();
      const data = dialog.open.mock.calls[0]![1].data;
      expect(data.release).toBe(false);
      expect(data.context).toBe('cms.pages.moderate');
      expect(data.release).toBe(false);

      expect(api.moderate).toHaveBeenCalledWith(12, 'Policy review');
      // Re-fetch, not an optimistic flip: the response carries no entity.
      expect(api.listRecords.mock.calls.length).toBe(before + 1);
    });

    it('does nothing at all when the dialog is dismissed', async () => {
      TestBed.resetTestingModule();
      confirmed = false;
      await configure();
      signInWith(['cms-pages.show', 'cms-pages.moderate']);
      const scoped = TestBed.createComponent(CmsPageListComponent);
      scoped.detectChanges();
      await scoped.whenStable();
      const before = api.listRecords.mock.calls.length;

      scoped.componentInstance.confirmModerate(pageRow());

      expect(api.moderate).not.toHaveBeenCalled();
      expect(api.listRecords.mock.calls.length).toBe(before);
    });

    it('is hidden for a page that is already archived', () => {
      expect(fixture.componentInstance.canModerate(pageRow())).toBe(true);
      expect(
        fixture.componentInstance.canModerate({ ...pageRow(), status: CmsPageStatus.ARCHIVED }),
      ).toBe(false);
    });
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

function pageRow(): CmsPage {
  return {
    id: 12,
    tenant_id: 3,
    slug: 'returns-policy',
    status: CmsPageStatus.PUBLISHED,
    status_label: 'Published',
    published_at: '2026-07-01T09:00:00+00:00',
    sort_order: 1,
    title: 'سياسة الإرجاع',
    content: '<p>Body</p>',
    meta_title: null,
    meta_description: null,
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
