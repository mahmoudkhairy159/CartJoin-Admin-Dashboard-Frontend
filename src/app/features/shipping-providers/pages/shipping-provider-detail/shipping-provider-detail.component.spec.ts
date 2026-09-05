import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { ShippingProvider } from '@domain/models/shipping-provider.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { ShippingProviderDetailComponent } from './shipping-provider-detail.component';

describe('ShippingProviderDetailComponent', () => {
  let fixture: ComponentFixture<ShippingProviderDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '7' }));
    api = {
      show: vi.fn(() => of(providerRow())),
      destroy: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    await TestBed.configureTestingModule({
      imports: [ShippingProviderDetailComponent],
      providers: [
        provideRouter([{ path: 'shipping-providers', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ShippingProvidersApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();

    signInWith([
      'shipping-providers.show',
      'shipping-providers.update',
      'shipping-providers.destroy',
    ]);
  });

  it('renders code, name, status and both capability flags', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('manual');
    expect(rendered).toContain('Manual carrier');
    expect(rendered).toContain('shippingProviders.status.active');
    expect(rendered).toContain('shippingProviders.boolean.yes');
    expect(rendered).toContain('shippingProviders.boolean.no');
  });

  it('renders no relationship tabs — no verified admin-list relation exists', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.overviewTabs).toHaveLength(1);
  });

  it('renders the not-found state on a 404 without navigating or ending the session', () => {
    api.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'Not found.' })));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    expect(query('app-not-found-state')).not.toBeNull();
    expect(text()).toContain('shippingProviders.detail.notFound.title');
    expect(query('app-error-state')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves every mutating detail control absent for a view-only actor', () => {
    TestBed.resetTestingModule();
    return setup().then(() => {
      signInWith(['shipping-providers.show']);
      fixture = TestBed.createComponent(ShippingProviderDetailComponent);
      fixture.detectChanges();

      expect(query('[data-testid="shipping-provider-edit-7"]')).toBeNull();
      expect(query('[data-testid="shipping-provider-delete-7"]')).toBeNull();
    });
  });

  it('dispatches delete only after confirmation and returns to the list', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="shipping-provider-delete-7"]') as HTMLElement | null)?.click();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'shippingProviders.delete.title',
          body: 'shippingProviders.delete.prompt',
          bodyParams: { code: 'manual', name: 'Manual carrier' },
          confirmLabel: 'shippingProviders.actions.delete',
          destructive: true,
        }),
      }),
    );
    expect(api.destroy).toHaveBeenCalledWith(7);
    expect(navigate).toHaveBeenCalledWith(['/shipping-providers']);
  });

  /**
   * SHIPPROV-OPEN-2: destroy on an unknown id returns 500, not 404, after a
   * successful GET — the detail screen treats that as "vanished, refresh"
   * rather than a crash.
   */
  it('treats a 500 from delete after a successful load as vanished, not a crash', () => {
    api.destroy.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'Failed to delete.' })),
    );
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="shipping-provider-delete-7"]') as HTMLElement | null)?.click();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  function setup() {
    return TestBed.configureTestingModule({
      imports: [ShippingProviderDetailComponent],
      providers: [
        provideRouter([{ path: 'shipping-providers', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ShippingProvidersApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();
  }

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function providerRow(overrides: Partial<ShippingProvider> = {}): ShippingProvider {
  return {
    id: 7,
    code: 'manual',
    name: 'Manual carrier',
    status: 1,
    supports_labels: 1,
    supports_tracking: 0,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    ...overrides,
  };
}
