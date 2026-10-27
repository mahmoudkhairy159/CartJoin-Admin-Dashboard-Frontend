import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { PriceList } from '@domain/models/price-list.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import { PriceListDetailComponent } from './price-list-detail.component';

describe('PriceListDetailComponent', () => {
  let fixture: ComponentFixture<PriceListDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  function configure(
    id: string,
    response: Observable<PriceList | never>,
    permissions: readonly PermissionKey[] = ['price_lists.show', 'user_groups.show'],
  ) {
    api = { show: vi.fn(() => response) };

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
            queryParamMap: of(convertToParamMap({})),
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
    expect(api.show).not.toHaveBeenCalled();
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

  /**
   * The items relation is serialized whole; there is no `/price-list-items`
   * route on this guard, so the embedded set is one page, never a partial one.
   */
  it('presents the complete embedded items set as a single non-paginated page', () => {
    configure('31', of(priceListRow()));
    const items = fixture.componentInstance.items();

    expect(items.items).toHaveLength(2);
    expect(items.pagination.total).toBe(2);
    expect(items.pagination.last_page).toBe(1);
    expect(items.pagination.per_page).toBe(2);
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

  it('declares an items tab counted from the embedded set, and no lazy related tab', () => {
    configure('31', of(priceListRow()));
    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual(['overview', 'items']);
    expect(fixture.componentInstance.tabs()[1]!.count).toBe(2);
  });

  it('links the owning user group only when the admin holds user_groups.show', () => {
    configure('31', of(priceListRow()));
    expect(fixture.componentInstance.userGroupLink(priceListRow())).toEqual(['/user-groups', 7]);
    expect(fixture.componentInstance.userGroupLabel(priceListRow())).toBe('#7');

    TestBed.resetTestingModule();
    configure('31', of(priceListRow()), ['price_lists.show']);
    expect(fixture.componentInstance.userGroupLink(priceListRow())).toBeNull();
    // The label survives the denied destination — readable text, not a gap.
    expect(fixture.componentInstance.userGroupLabel(priceListRow())).toBe('#7');
  });

  /** No `variant` entry in ENTITY_DESTINATIONS — plain text, never an anchor. */
  it('renders variant ids as plain text', () => {
    configure('31', of(priceListRow()));
    const host = fixture.nativeElement as HTMLElement;
    const column = fixture.componentInstance
      .itemColumns()
      .find((candidate) => candidate.key === 'variant_id')!;

    expect(column.reference).toBeUndefined();
    expect(host.querySelector('a[href="/variants/900"]')).toBeNull();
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
      { id: 501, price_list_id: 31, variant_id: 900, price: '129.99', min_quantity: 1 },
      { id: 502, price_list_id: 31, variant_id: 901, price: '119.5000', min_quantity: 10 },
    ],
  };
}
