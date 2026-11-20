import { I18nService } from '@core/i18n/i18n.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { PackingApiService } from './packing-api.service';
import { PackingPageComponent } from './packing-page.component';
import { PackingState } from './packing.model';

describe('Platform packing oversight', () => {
  let api: { show: ReturnType<typeof vi.fn>; events: ReturnType<typeof vi.fn> };
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const state = (id: number) =>
    ({
      order_id: id,
      order_number: `ORD-${id}`,
      items: [],
      parcels: [],
      allocations: [],
      readiness_errors: [],
      events: [],
      history_before_id: null,
    }) as unknown as PackingState;
  beforeEach(() => {
    params = new BehaviorSubject(convertToParamMap({ id: '7' }));
    api = { show: vi.fn((id: number) => of(state(id))), events: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: PackingApiService, useValue: api },
        { provide: I18nService, useValue: { language: () => 'en' } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params.value }, paramMap: params },
        },
      ],
    });
  });
  function create() {
    return TestBed.runInInjectionContext(() => new PackingPageComponent());
  }
  it('has no save, confirm, reopen or void commands', () => {
    const page = create();
    expect(page.hasUnsavedChanges()).toBe(false);
    expect('command' in page).toBe(false);
    expect('voidParcel' in page).toBe(false);
    expect(page.state()?.order_id).toBe(7);
  });
  it('renders a cross-workspace 404 as unavailable without changing authentication', () => {
    api.show.mockReturnValue(throwError(() => ({ statusCode: 404 })));
    const page = create();
    expect(page.error()).toBe('packing.notFound');
    expect(page.state()).toBeNull();
  });
  it('does not replace the new order with a late response from a previous route', () => {
    const old = new Subject<PackingState>();
    api.show.mockReturnValueOnce(old);
    const page = create();
    params.next(convertToParamMap({ id: '8' }));
    old.next(state(7));
    expect(page.orderId).toBe(8);
    expect(page.state()?.order_id).toBe(8);
  });
  it('retains current data if a refresh returns no envelope data', () => {
    const page = create();
    api.show.mockReturnValue(of(undefined));
    page.refresh();
    expect(page.error()).toBe('packing.loadError');
    expect(page.state()?.order_id).toBe(7);
  });

  it('renders a skeleton on initial load and keeps the loaded order during refresh', () => {
    const initial = new Subject<PackingState>();
    api.show.mockReturnValueOnce(initial);
    const fixture = TestBed.createComponent(PackingPageComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('cj-skeleton')).not.toBeNull();

    initial.next(state(7));
    fixture.detectChanges();
    const refresh = new Subject<PackingState>();
    api.show.mockReturnValueOnce(refresh);
    fixture.componentInstance.refresh();
    fixture.detectChanges();
    expect(host.querySelector('cj-skeleton')).toBeNull();
    expect(host.textContent).toContain('ORD-7');
  });
});
