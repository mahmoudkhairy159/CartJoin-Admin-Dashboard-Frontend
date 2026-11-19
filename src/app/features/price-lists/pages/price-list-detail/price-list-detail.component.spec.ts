import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import {
  ActivatedRoute,
  ParamMap,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { PriceList } from '@domain/models/price-list.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import { PriceListDetailComponent } from './price-list-detail.component';

describe('PriceListDetailComponent', () => {
  let fixture: ComponentFixture<PriceListDetailComponent>;
  let api: { showSummary: ReturnType<typeof vi.fn>; listItems: ReturnType<typeof vi.fn> };
  let queries: BehaviorSubject<ParamMap>;

  function configure(
    id: string,
    response: Observable<PriceList | never>,
    permissions: readonly PermissionKey[] = ['price_lists.show', 'user_groups.show'],
    tab = 'overview',
  ) {
    queries = new BehaviorSubject(convertToParamMap({ tab }));
    api = {
      showSummary: vi.fn(() => response),
      listItems: vi.fn((_id: number, page: number, perPage: number) =>
        of({
          items: priceListRow().items,
          pagination: { total: 212, per_page: perPage, current_page: page, last_page: 22 },
        }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [PriceListDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: PriceListsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id })),
            queryParamMap: queries,
            snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    signInWith(permissions);

    fixture = TestBed.createComponent(PriceListDetailComponent);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('renders the show response into the overview facts', () => {
    configure('31', of(priceListRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.title()).toBe('Wholesale EGP');
    expect(host.textContent).toContain('Wholesale EGP');
    expect(host.textContent).toContain('EGP');
  });

  it('renders a neutral not-found state for 404 — never a logout', async () => {
    const error = { statusCode: 404, message: 'Not found' } as ApiError;
    configure(
      '9999',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  /** A non-numeric segment never reaches the API — it is "no id". */
  it('renders not-found for a non-numeric id without calling the endpoint', () => {
    configure('abc', of(priceListRow()));
    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(api.showSummary).not.toHaveBeenCalled();
  });

  it('renders the error state for any other failure', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure(
      '31',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Server error');
  });

  it('navigates back to the price-list list', () => {
    configure('31', of(priceListRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/price-lists']);
  });

  it('loads items only on the Items tab and passes through the requested server page', async () => {
    configure('31', of(priceListRow()));
    await fixture.whenStable();
    expect(api.listItems).not.toHaveBeenCalled();

    queries.next(convertToParamMap({ tab: 'items', page: 21, per_page: 10 }));
    await fixture.whenStable();

    expect(api.listItems).toHaveBeenCalledWith(31, 21, 10);
    expect(fixture.componentInstance.itemPageState()).toMatchObject({
      status: 'ready',
      page: { pagination: { current_page: 21, total: 212 } },
    });
  });

  it('returns an out-of-range item page to the last available server page', async () => {
    configure('31', of(priceListRow()));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    queries.next(convertToParamMap({ tab: 'items', page: 23 }));
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { page: 22, per_page: 10 },
        replaceUrl: true,
      }),
    );
  });

  /** Raw model attribute — rendered verbatim, never parsed or reformatted. */
  it('renders each item price exactly as the backend sent it', () => {
    configure('31', of(priceListRow()));
    const column = fixture.componentInstance
      .itemColumns()
      .find((candidate) => candidate.key === 'price')!;

    expect(column.cell!(priceListRow().items![0]!)).toBe('129.99');
    expect(column.cell!(priceListRow().items![1]!)).toBe('119.5000');
  });

  it('shows the percentage adjustment label for an item with a null price', async () => {
    configure('31', of(priceListRow()), ['price_lists.show'], 'items');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('priceLists.items.percentageAdjustment');
  });

  it('shows the item count and effective state from the summary', () => {
    configure(
      '31',
      of({ ...priceListRow(), items: undefined, items_count: 212, effective_state: 'scheduled' }),
    );
    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual(['overview', 'items']);
    expect(fixture.componentInstance.tabs()[1]!.count).toBe(212);
    expect(fixture.nativeElement.textContent).toContain('priceLists.states.scheduled');
  });

  /**
   * The user group is a registered `user-group` destination: `app-entity-link`
   * gates the anchor on the destination's own `user_groups.show` key, and the
   * label degrades to the muted `#id` (the payload carries no group name).
   */
  it('renders the embedded user group name when available', () => {
    configure('31', of({ ...priceListRow(), user_group_name: 'Wholesale buyers' }));
    const link = fixture.nativeElement.querySelector('a[href="/user-groups/7"]');
    expect(link.textContent).toContain('Wholesale buyers');
  });

  it('links the owning user group only when the admin holds user_groups.show', () => {
    configure('31', of(priceListRow()));
    let host = fixture.nativeElement as HTMLElement;
    const link = host.querySelector('a[href="/user-groups/7"]');
    expect(link).not.toBeNull();
    expect(link!.textContent).toContain('#7');

    TestBed.resetTestingModule();
    configure('31', of(priceListRow()), ['price_lists.show']);
    host = fixture.nativeElement as HTMLElement;
    // The destination is denied — the muted id survives as readable text.
    expect(host.querySelector('a[href="/user-groups/7"]')).toBeNull();
    expect(host.textContent).toContain('#7');
  });

  /** No `variant` entry in ENTITY_DESTINATIONS — a label, never an anchor. */
  it('keeps readable variant labels and start alignment', () => {
    configure('31', of(priceListRow()));
    const host = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;
    const column = fixture.componentInstance
      .itemColumns()
      .find((candidate) => candidate.key === 'variant_id')!;

    expect(column.align).toBe('start');
    expect(host.querySelector('a[href="/variants/900"]')).toBeNull();
    // The items tab is lazily rendered (only the overview mounts on load), so
    // assert the label mapping: enriched name first, SKU second, muted id last.
    expect(component.variantLabel(priceListRow().items![0]!)).toBe('Cotton T-Shirt / Navy');
    expect(component.variantLabel(priceListRow().items![1]!)).toBe('RUG-L-IND');
    expect(
      component.variantLabel({
        id: 503,
        price_list_id: 31,
        variant_id: 902,
        price: '1.00',
        min_quantity: 1,
      }),
    ).toBeNull();
  });

  it('links variants to their product and leaves missing product ids as plain text', async () => {
    configure('31', of(priceListRow()), ['price_lists.show', PRODUCT_PERMISSIONS.show], 'items');
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href="/products/42"]')?.textContent).toContain(
      'Cotton T-Shirt / Navy',
    );
    expect(host.textContent).toContain('RUG-L-IND');
    expect([...host.querySelectorAll('a')].some((a) => a.textContent?.includes('RUG-L-IND'))).toBe(
      false,
    );
  });

  it('preserves the variant label when product show permission is denied', async () => {
    configure('31', of(priceListRow()), ['price_lists.show'], 'items');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/products/42"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Cotton T-Shirt / Navy');
  });

  /** Read-only surface: no write CTA anywhere on the screen. */
  it('renders navigation only — no edit, delete, toggle or export control', () => {
    configure('31', of(priceListRow()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('priceLists.actions.edit');
    expect(host.textContent).not.toContain('priceLists.actions.delete');
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.textContent).toContain('priceLists.actions.backToList');
  });
});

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
    created_at: '2026-01-04T09:12:44.000000Z',
    updated_at: '2026-02-11T08:01:02.000000Z',
    items: [
      {
        id: 501,
        price_list_id: 31,
        variant_id: 900,
        product_id: 42,
        variant_name: 'Cotton T-Shirt / Navy',
        variant_sku: 'CTT-NAV-M',
        price: '129.99',
        min_quantity: 1,
      },
      {
        id: 502,
        price_list_id: 31,
        variant_id: 901,
        variant_sku: 'RUG-L-IND',
        price: '119.5000',
        min_quantity: 10,
      },
      {
        id: 503,
        price_list_id: 31,
        variant_id: 902,
        variant_sku: 'HAT-ONE',
        price: null,
        min_quantity: 1,
      },
    ],
  };
}
