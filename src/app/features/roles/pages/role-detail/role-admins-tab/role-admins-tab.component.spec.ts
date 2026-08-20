import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { Paginated } from '@core/models/paginated.model';
import { AdministratorListItem } from '@domain/models/admin.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { provideTranslateStub } from '../../../../../../testing/translate.stub';
import { RoleAdminsTabComponent } from './role-admins-tab.component';

type AdminPage = Paginated<AdministratorListItem>;

describe('RoleAdminsTabComponent', () => {
  let fixture: ComponentFixture<RoleAdminsTabComponent>;
  let component: RoleAdminsTabComponent;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let list: ReturnType<typeof makeList>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '2' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    list = makeList();

    await TestBed.configureTestingModule({
      imports: [RoleAdminsTabComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: AdminsApiService, useValue: { list } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$, queryParamMap: queryParamMap$ },
        },
      ],
    });

    fixture = TestBed.createComponent(RoleAdminsTabComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('roleId', 2);
  });

  it('does not fetch while the admins tab is not the selected tab', () => {
    fixture.detectChanges();

    expect(list).not.toHaveBeenCalled();
    expect(component.status()).toBe('idle');
  });

  it('fetches the role-filtered admins page once the tab is selected', () => {
    queryParamMap$.next(convertToParamMap({ tab: 'admins' }));
    fixture.detectChanges();

    expect(list).toHaveBeenCalledWith({ roleId: 2, page: 1, per_page: 10 });
    expect(component.status()).toBe('ready');
    expect(component.page()?.pagination.total).toBe(1);
  });

  it('carries the host route pager into the request', () => {
    queryParamMap$.next(convertToParamMap({ tab: 'admins', page: '3', per_page: '25' }));
    fixture.detectChanges();

    expect(list).toHaveBeenCalledWith({ roleId: 2, page: 3, per_page: 25 });
  });

  it('ignores an invalid pager and falls back to the first page', () => {
    queryParamMap$.next(convertToParamMap({ tab: 'admins', page: '0', per_page: 'abc' }));
    fixture.detectChanges();

    expect(list).toHaveBeenCalledWith({ roleId: 2, page: 1, per_page: 10 });
  });

  it('emits the loaded total so the tab label can show a count', () => {
    const totals: (number | null)[] = [];
    component.totalChange.subscribe((total) => totals.push(total));

    queryParamMap$.next(convertToParamMap({ tab: 'admins' }));
    fixture.detectChanges();

    expect(totals).toContain(1);
  });

  it('resets to idle and clears the total when the route moves to another role', () => {
    queryParamMap$.next(convertToParamMap({ tab: 'admins' }));
    fixture.detectChanges();

    const totals: (number | null)[] = [];
    component.totalChange.subscribe((total) => totals.push(total));
    // Two roles share a query string, so only paramMap re-emits.
    paramMap$.next(convertToParamMap({ id: '5' }));

    expect(totals[0]).toBeNull();
  });

  it('surfaces a failed fetch as the error state with the backend message', () => {
    list.mockImplementationOnce(() => throwError(() => ({ statusCode: 500, message: 'boom' })));

    queryParamMap$.next(convertToParamMap({ tab: 'admins' }));
    fixture.detectChanges();

    expect(component.status()).toBe('error');
    expect(component.errorMessage()).toBe('boom');
  });

  it('treats an empty envelope as an empty page rather than an error', () => {
    list.mockImplementationOnce(() => of(undefined));

    queryParamMap$.next(convertToParamMap({ tab: 'admins' }));
    fixture.detectChanges();

    expect(component.status()).toBe('ready');
    expect(component.page()?.items).toEqual([]);
  });

  it('hands off to the admins list with the role filter pre-applied', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    fixture.detectChanges();

    component.goToFilteredAdmins();

    expect(navigate).toHaveBeenCalledWith(['/admins'], { queryParams: { roleId: 2 } });
  });
});

function makeList() {
  // The API surface returns `Paginated<T> | undefined`, so the double must too.
  return vi.fn((_query: unknown): Observable<AdminPage | undefined> => of(adminPage()));
}

function adminPage(): AdminPage {
  return {
    items: [
      {
        id: 9,
        name: 'Ops',
        username: 'ops',
        email: 'ops@example.com',
        phone: '+201000000000',
        is_active: 1,
      } as AdministratorListItem,
    ],
    pagination: {
      total: 1,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: 1,
    },
  };
}
