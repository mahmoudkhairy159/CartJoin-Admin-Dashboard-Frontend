import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FlashSale } from '@domain/models/flash-sale.model';
import { FlashSaleStatus } from '@domain/enums/flash-sale-status';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { FlashSaleDetailComponent } from './flash-sale-detail.component';

const sale: FlashSale = {
  id: 5,
  tenant_id: 2,
  name: 'Sale',
  status: FlashSaleStatus.ACTIVE,
  starts_at: null,
  ends_at: null,
  image_url: null,
  created_at: null,
  updated_at: null,
  products: [
    {
      id: 10,
      variant_id: 900,
      product_id: 42,
      product_name: 'Coffee',
      sale_price: '12.30',
      stock_limit: 100,
      sold_count: 4,
    },
  ],
};

describe('FlashSaleDetailComponent relationships', () => {
  beforeEach(() => {
    const params = convertToParamMap({ id: '5' });
    TestBed.configureTestingModule({
      imports: [FlashSaleDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(params),
            queryParamMap: of(convertToParamMap({ tab: 'products' })),
            snapshot: { paramMap: params },
          },
        },
        { provide: FlashSalesApiService, useValue: { show: () => of(sale) } },
      ],
    });
    signInWith(['flash-sales.show', 'catalog.products.show']);
  });
  it('links sale rows by product id and preserves the decimal-string price', async () => {
    const fixture = TestBed.createComponent(FlashSaleDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/products/42"]')?.textContent).toContain(
      'Coffee',
    );
    expect(fixture.nativeElement.querySelector('a[href="/products/900"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('12.30');
    expect(fixture.nativeElement.querySelector('app-paginator')).toBeNull();
  });
});
