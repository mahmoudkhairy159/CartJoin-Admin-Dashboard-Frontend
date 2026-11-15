import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { UserGroup } from '@domain/models/user-group.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { UserGroupsApiService } from '../../services/user-groups-api.service';
import { UserGroupListComponent } from './user-group-list.component';

describe('UserGroupListComponent', () => {
  let fixture: ComponentFixture<UserGroupListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  async function configure(
    options: {
      rows?: readonly UserGroup[];
      query?: Record<string, string>;
      providers?: unknown[];
    } = {},
  ) {
    const queryParamMap = convertToParamMap({ page: '1', ...(options.query ?? {}) });
    api = { listRecords: vi.fn(() => of(page(options.rows ?? [userGroupRow()]))) };

    await TestBed.configureTestingModule({
      imports: [UserGroupListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: UserGroupsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdownPage([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
        ...((options.providers ?? []) as never[]),
      ],
    }).compileComponents();

    signInWith(['user_groups.show']);

    fixture = TestBed.createComponent(UserGroupListComponent);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('exposes the full description when the cell is truncated', async () => {
    await configure();
    const description = fixture.nativeElement.querySelector(
      '.user-group-list__description',
    ) as HTMLElement;
    expect(description.title).toBe('Repeat wholesale customers');
    expect(description.textContent?.trim()).toBe(description.title);
  });

  it('round-trips the URL query through the list request', async () => {
    await configure();
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** `per_page` default 10; sorting only on the three whitelisted columns. */
  it('declares the server-honoured page sizes and only the whitelisted sortable columns', async () => {
    await configure();
    expect(fixture.componentInstance.defaultPageSize).toBe(10);
    expect(fixture.componentInstance.pageSizeOptions).toEqual([10, 25, 50]);
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
  });

  /** Read-only surface: no create route, no mutation, so no CTA anywhere. */
  it('renders no create, edit, delete or export control', async () => {
    await configure();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-user-group"]')).toBeNull();
    expect(host.textContent).not.toContain('userGroups.actions.create');
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('.ri-delete-bin-line')).toBeNull();
    expect(host.querySelector('.ri-edit-2-line')).toBeNull();
  });

  it('offers exactly the three filter keys the controller whitelists', async () => {
    await configure();
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'isDefault',
      'dateRange',
    ]);
  });

  it('flags the cross-tenant view with an all-tenants badge until tenantId is set', async () => {
    await configure();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="user-groups-all-tenants"]',
      ),
    ).not.toBeNull();

    TestBed.resetTestingModule();
    await configure({ query: { tenantId: '4' } });
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="user-groups-all-tenants"]',
      ),
    ).toBeNull();
  });

  /**
   * The Admin resource embeds `tenant: {id, name}` — unlike price lists, whose
   * resource emits `tenant_id` alone — so the name is the record's own.
   */
  it('reads the owning tenant name off the embedded object', async () => {
    await configure();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
    // An id the session lookup has never seen still resolves, because the
    // record carries the name itself.
    expect(fixture.componentInstance.tenantName({ ...userGroupRow(), tenant_id: 999 })).toBe(
      'Acme',
    );
    // And a `whenLoaded` elision degrades to `#id`, never an empty cell.
    expect(
      fixture.componentInstance.tenantName({
        ...userGroupRow(),
        tenant_id: 999,
        tenant: undefined,
      }),
    ).toBe('#999');
  });

  it('renders the row with a view action linking the detail route', async () => {
    await configure();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('VIP buyers');
    expect(fixture.componentInstance.memberCount(userGroupRow())).toBe('24');
    expect(fixture.componentInstance.detailLink(userGroupRow())).toEqual(['/user-groups', 7]);
    expect(host.querySelector('.user-group-list__actions .dot-btn')).not.toBeNull();
  });

  it('renders the unfiltered empty state when the page is empty', async () => {
    await configure({ rows: [] });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('userGroups.list.empty.title');
    expect(host.textContent).not.toContain('userGroups.list.filteredEmpty.title');
  });

  it('renders the filtered empty state when a filter is active', async () => {
    await configure({ rows: [], query: { search: 'nothing' } });
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.isFiltered()).toBe(true);
    expect(host.textContent).toContain('userGroups.list.filteredEmpty.title');
  });

  describe('embedded as a related list', () => {
    beforeEach(async () => {
      await configure({ providers: [{ provide: RELATED_LIST_SCOPE, useValue: { tenantId: 4 } }] });
      await fixture.whenStable();
    });

    it('applies the immutable parent scope to the fetch', () => {
      expect(api.listRecords.mock.calls[0]![0].tenantId).toBe(4);
    });

    it('hides the scoped filter control while keeping the rest', () => {
      const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
      expect(keys).not.toContain('tenantId');
      expect(keys).toEqual(['isDefault', 'dateRange']);
    });
  });
});

function page(items: readonly UserGroup[]) {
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

function dropdownPage(options: readonly { id: number; name: string }[]) {
  return {
    items: [...options],
    pagination: {
      total: options.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: options.length,
    },
  };
}

function userGroupRow(): UserGroup {
  return {
    id: 7,
    tenant_id: 4,
    name: 'VIP buyers',
    description: 'Repeat wholesale customers',
    is_default: false,
    tenant: { id: 4, name: 'Acme' },
    member_count: 24,
    created_at: '2026-01-04T09:12:44.000000Z',
    updated_at: '2026-02-11T08:01:02.000000Z',
  };
}
