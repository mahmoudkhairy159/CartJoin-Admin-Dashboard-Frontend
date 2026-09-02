import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { Country } from '@domain/models/geo.model';
import { DetailTabsComponent } from '@shared/components/detail-tabs/detail-tabs.component';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GeoLookupService } from '../../services/geo-lookup.service';
import { GeoResourceService } from '../../services/geo-resource.service';
import { GeoDetailComponent } from './geo-detail.component';

describe('GeoDetailComponent', () => {
  let fixture: ComponentFixture<GeoDetailComponent>;
  let geoApi: {
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    mutationsFor: (level: string) => { destroy: unknown; toggleActive: unknown };
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function setup(level: 'country' | 'state' | 'city', permissions: PermissionKey[]): void {
    TestBed.resetTestingModule();
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '250' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    geoApi = {
      show: vi.fn(() => of(countryDetail(250))),
      destroy: vi.fn(() => of(undefined)),
      toggleActive: vi.fn(() => of(undefined)),
      mutationsFor: () => ({
        destroy: geoApi.destroy,
        toggleActive: geoApi.toggleActive,
      }),
    };

    TestBed.configureTestingModule({
      imports: [GeoDetailComponent],
      providers: [
        provideRouter([{ path: 'geo/countries/:id', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: GeoResourceService, useValue: geoApi },
        {
          provide: GeoLookupService,
          useValue: {
            countries: vi.fn(() => of({ items: [], pagination: { total: 0 } })),
            states: vi.fn(() => of({ items: [], pagination: { total: 0 } })),
            cities: vi.fn(() => of({ items: [], pagination: { total: 0 } })),
            invalidate: vi.fn(),
            childCounts: vi.fn(() => of({ states: 0, cities: 0 })),
          },
        },
        { provide: MatDialog, useValue: { open: vi.fn(() => ({ afterClosed: () => of(true) })) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: {
              data: { geoLevel: level },
              paramMap: paramMap$.value,
              queryParamMap: queryParamMap$.value,
            },
          },
        },
      ],
    });

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(permissions));
  }

  it('renders overview tabs for countries with states and cities when permitted', () => {
    setup('country', [...COUNTRY_PERMISSIONS, 'states.show', 'cities.show', 'taxes.show']);
    fixture = TestBed.createComponent(GeoDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="geo-detail-tabs"]')).not.toBeNull();
    expect(text()).toContain('geo.tabs.overview');
    expect(text()).toContain('geo.tabs.states');
    expect(text()).toContain('geo.tabs.cities');
    expect(text()).toContain('geo.tabs.taxes');
    expect(text()).toContain('Egypt');
  });

  it('hides the States tab without states.show', () => {
    setup('country', [...COUNTRY_PERMISSIONS, 'cities.show']);
    fixture = TestBed.createComponent(GeoDetailComponent);
    fixture.detectChanges();

    expect(
      detailTabs()
        .visibleTabs()
        .map((tab) => tab.id),
    ).toEqual(['overview', 'cities']);
  });

  it('writes the selected tab id and clears embedded list query params', () => {
    setup('country', [...COUNTRY_PERMISSIONS, 'states.show', 'cities.show', 'taxes.show']);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(GeoDetailComponent);
    fixture.detectChanges();

    detailTabs().selectTab(1);

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({
          tab: 'states',
          page: null,
          countryId: null,
          stateId: null,
        }),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
  });

  it('renders city details in the shared Overview tab', () => {
    setup('city', ['cities.show', 'cities.update', 'cities.destroy']);
    geoApi.show.mockReturnValueOnce(
      of({
        ...countryDetail(77),
        id: 77,
        country_id: 250,
        state_id: 12,
        country_name: 'Egypt',
        state_name: 'Cairo',
        code: undefined,
        phone_code: undefined,
      } as never),
    );
    fixture = TestBed.createComponent(GeoDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="geo-detail-tabs"]')).not.toBeNull();
    expect(text()).toContain('geo.detail.names');
  });

  function detailTabs(): DetailTabsComponent {
    return fixture.debugElement.query(By.directive(DetailTabsComponent))
      .componentInstance as DetailTabsComponent;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});

const COUNTRY_PERMISSIONS: PermissionKey[] = [
  'countries.show',
  'countries.create',
  'countries.update',
  'countries.destroy',
  'countries.export',
];

function countryDetail(id: number): Country {
  return {
    id,
    currencyId: null,
    code: 'EG',
    phone_code: '+20',
    timezone: 'Africa/Cairo',
    name: 'Egypt',
    currency: null,
    is_active: 1,
    longitude: '31.2357000',
    latitude: '30.0444000',
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-01-02T00:00:00+00:00',
    translations: {
      en: { name: 'Egypt' },
      ar: { name: 'مصر' },
    },
  };
}

function adminWithPermissions(permissions: PermissionKey[]): Administrator {
  return {
    id: 1,
    name: 'Operator',
    email: 'operator@example.test',
    role: {
      id: 1,
      permission_type: RolePermissionType.CUSTOM,
      permissions,
    },
  } as unknown as Administrator;
}
