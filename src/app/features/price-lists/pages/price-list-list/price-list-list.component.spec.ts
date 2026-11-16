import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PriceList } from '@domain/models/price-list.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { UserGroupsApiService } from '@features/user-groups/services/user-groups-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import { PriceListListComponent } from './price-list-list.component';

describe('PriceListListComponent', () => {
  let fixture: ComponentFixture<PriceListListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  async function configure(
    options: {
      rows?: readonly PriceList[];
      query?: Record<string, string>;
      providers?: unknown[];
      /** The signed-in admin's keys; both are needed for the user-group picker. */
      permissions?: readonly PermissionKey[];
    } = {},
  ) {
    const queryParamMap = convertToParamMap({ page: '1', ...(options.query ?? {}) });
    api = { listRecords: vi.fn(() => of(page(options.rows ?? [priceListRow()]))) };

    await TestBed.configureTestingModule({
      imports: [PriceListListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: PriceListsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdownPage([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(dropdownPage([{ id: 1, name: 'Egyptian Pound' }])) },
        },
        {
          provide: UserGroupsApiService,
          useValue: { listOptions: () => of(dropdownPage([{ id: 7, name: 'VIP buyers' }])) },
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

    signInWith(options.permissions ?? ['price_lists.show', 'user_groups.show']);

    fixture = TestBed.createComponent(PriceListListComponent);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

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
    expect(host.querySelector('[data-testid="create-price-list"]')).toBeNull();
    expect(host.textContent).not.toContain('priceLists.actions.create');
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('.ri-delete-bin-line')).toBeNull();
    expect(host.querySelector('.ri-edit-2-line')).toBeNull();
  });

  it('offers exactly the filter keys the controller whitelists', async () => {
    await configure();
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'userGroupId',
      'currencyId',
      'isActive',
      'dateRange',
    ]);
  });

  it('flags the cross-tenant view with an all-tenants badge until tenantId is set', async () => {
    await configure();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="price-lists-all-tenants"]',
      ),
    ).not.toBeNull();

    TestBed.resetTestingModule();
    await configure({ query: { tenantId: '4' } });
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="price-lists-all-tenants"]',
      ),
    ).toBeNull();
  });

  it('renders the row with a view action linking the detail route', async () => {
    await configure();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Wholesale EGP');
    expect(host.textContent).toContain('EGP');
    expect(fixture.componentInstance.detailLink(priceListRow())).toEqual(['/price-lists', 31]);
    expect(host.querySelector('.price-list-list__actions .dot-btn')).not.toBeNull();
  });

  /** PL-OPEN-1 — the resource emits `tenant_id` only, so the name is looked up. */
  it('resolves the owning tenant name from the cached lookup', async () => {
    await configure();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
  });

  /** No `user-group` or `variant` destination exists — never a guessed anchor. */
  /**
   * The admin list eager-loads the user group, so the column links to the
   * group with the payload name leading and the muted `#id` covering
   * pre-refresh payloads; without `user_groups.show` the text stays readable
   * (unlinked), and a group-less price list keeps the dash.
   */
  it('renders the user group as a readable name link from the payload name', async () => {
    await configure({ rows: [{ ...priceListRow(), user_group_name: 'Wholesale' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const link = host.querySelector('a[href="/user-groups/7"]');
    expect(link).not.toBeNull();
    expect(link?.textContent).toContain('Wholesale');
    expect(link?.textContent).not.toContain('#7');

    const resolve = fixture.componentInstance
      .columns()
      .find((column) => column.key === 'user_group_id')!.referenceName!;
    expect(resolve(priceListRow())).toBeNull();
    // The dash goes through i18n — the translate stub echoes the key.
    expect(resolve({ ...priceListRow(), user_group_id: null })).toBe('priceLists.emptyValue');
  });

  it('renders the unfiltered empty state when the page is empty', async () => {
    await configure({ rows: [] });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('priceLists.list.empty.title');
    expect(host.textContent).not.toContain('priceLists.list.filteredEmpty.title');
  });

  it('renders the filtered empty state when a filter is active', async () => {
    await configure({ rows: [], query: { search: 'nothing' } });
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.isFiltered()).toBe(true);
    expect(host.textContent).toContain('priceLists.list.filteredEmpty.title');
  });

  describe('embedded as a related list', () => {
    beforeEach(async () => {
      await configure({
        providers: [{ provide: RELATED_LIST_SCOPE, useValue: { userGroupId: 7 } }],
      });
      await fixture.whenStable();
    });

    it('applies the immutable parent scope to the fetch', () => {
      expect(api.listRecords.mock.calls[0]![0].userGroupId).toBe(7);
    });

    it('hides the scoped filter control while keeping the rest', () => {
      const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
      expect(keys).not.toContain('userGroupId');
      expect(keys).toEqual(['tenantId', 'currencyId', 'isActive', 'dateRange']);
    });
  });

  describe('without the user_groups.show key', () => {
    it('drops the user-group picker rather than rendering an input that would 403', async () => {
      await configure({ permissions: ['price_lists.show'] });

      expect(fixture.componentInstance.canPickUserGroup()).toBe(false);
      expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
        'tenantId',
        'currencyId',
        'isActive',
        'dateRange',
      ]);
    });
  });
});

function page(items: readonly PriceList[]) {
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

function priceListRow(): PriceList {
  return {
    id: 31,
    tenant_id: 4,
    user_group_id: 7,
    name: 'Wholesale EGP',
    currency_id: 1,
    currency_code: 'EGP',
    is_active: true,
    valid_from: '2026-01-01',
    valid_to: null,
    items_count: 2,
    created_at: '2026-01-04T09:12:44.000000Z',
    updated_at: '2026-02-11T08:01:02.000000Z',
  };
}
