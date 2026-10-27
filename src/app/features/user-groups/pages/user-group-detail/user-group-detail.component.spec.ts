import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { UserGroup } from '@domain/models/user-group.model';
import { PRICE_LIST_FILTER_SPEC } from '@features/price-lists/models/price-list-filters.model';
import { PRICE_LIST_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { UserGroupsApiService } from '../../services/user-groups-api.service';
import { UserGroupDetailComponent } from './user-group-detail.component';

describe('UserGroupDetailComponent', () => {
  let fixture: ComponentFixture<UserGroupDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };
  let paramMap: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function configure(id: string, response: Observable<UserGroup | never>) {
    api = { show: vi.fn(() => response) };
    paramMap = new BehaviorSubject(convertToParamMap({ id }));

    TestBed.configureTestingModule({
      imports: [UserGroupDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: UserGroupsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap,
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: paramMap.value, queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    signInWith(['user_groups.show', 'price_lists.show']);

    fixture = TestBed.createComponent(UserGroupDetailComponent);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('renders the show response into the overview facts', () => {
    configure('7', of(userGroupRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.title()).toBe('VIP buyers');
    expect(host.textContent).toContain('VIP buyers');
    expect(host.textContent).toContain('Repeat wholesale customers');
    expect(host.textContent).toContain('24');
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

  it('renders not-found for a non-numeric id without calling the endpoint', () => {
    configure('abc', of(userGroupRow()));
    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(api.show).not.toHaveBeenCalled();
  });

  it('renders the error state for any other failure', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure(
      '7',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Server error');
  });

  it('navigates back to the user-group list', () => {
    configure('7', of(userGroupRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/user-groups']);
  });

  /**
   * The Admin resource embeds `tenant: {id, name}`, so the owning-tenant name
   * and the header subtitle come off the record itself.
   */
  it('reads the owning tenant off the embedded object and links it', () => {
    configure('7', of(userGroupRow()));
    expect(fixture.componentInstance.subtitle()).toBe('Acme');
    expect(fixture.componentInstance.subtitleReference()).toEqual({ type: 'tenant', id: 4 });
  });

  /** UG-OPEN-1 closed — the count is a fact and the members drill-down is the scoped user list. */
  it('renders member_count as a fact and offers a users tab scoped by userGroupId', () => {
    configure('7', of(userGroupRow()));
    expect(fixture.componentInstance.memberCount(userGroupRow())).toBe('24');
    expect(fixture.componentInstance.memberCount({ ...userGroupRow(), member_count: 0 })).toBe('0');
    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual(['overview']);
    const users = fixture.componentInstance.relatedTabs().find((tab) => tab.id === 'users');
    expect(users?.scope).toEqual({ userGroupId: 7 });
    expect(Object.keys(users!.filters)).toContain('userGroupId');
  });

  /** Read-only surface: no write CTA anywhere on the screen. */
  it('renders navigation only — no edit, delete, member management or export', () => {
    configure('7', of(userGroupRow()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('userGroups.actions.edit');
    expect(host.textContent).not.toContain('userGroups.actions.delete');
    expect(host.textContent).not.toContain('userGroups.actions.addMembers');
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.textContent).toContain('userGroups.actions.backToList');
  });

  describe('the lazy "Price lists" related tab', () => {
    it('scopes the canonical price-list list to this group and gates it on price_lists.show', () => {
      configure('7', of(userGroupRow()));
      const tab = fixture.componentInstance.relatedTabs().find((t) => t.id === 'price-lists');

      expect(fixture.componentInstance.relatedTabs()).toHaveLength(2);
      expect(tab!.id).toBe('price-lists');
      expect(tab!.permission).toBe(PRICE_LIST_PERMISSIONS.show);
      // The immutable parent scope `ListPageController` applies as fixedFilters.
      expect(tab!.scope).toEqual({ userGroupId: 7 });
    });

    /**
     * `app-detail-tabs` resets exactly these query params when the tab changes,
     * so a filter left over from another tab never leaks into the embedded list.
     */
    it('carries the price-list filter spec so a tab switch resets its query params', () => {
      configure('7', of(userGroupRow()));
      const tab = fixture.componentInstance.relatedTabs().find((t) => t.id === 'price-lists');
      expect(tab!.filters).toBe(PRICE_LIST_FILTER_SPEC);
      expect(Object.keys(tab!.filters)).toEqual([
        'tenantId',
        'userGroupId',
        'currencyId',
        'isActive',
        'dateRange',
      ]);
    });

    it('lazily loads the canonical price-list list component', async () => {
      configure('7', of(userGroupRow()));
      const tab = fixture.componentInstance.relatedTabs().find((t) => t.id === 'price-lists');
      const component = await tab!.load();
      // The bundler prefixes the emitted class (`_PriceListListComponent`), so
      // match the identity rather than the exact symbol name.
      expect((component as { name: string }).name).toContain('PriceListListComponent');
    });

    it('re-scopes when the parent id changes', async () => {
      configure('7', of(userGroupRow()));
      expect(fixture.componentInstance.relatedTabs()[0]!.scope).toEqual({ userGroupId: 7 });

      api.show.mockReturnValue(of({ ...userGroupRow(), id: 8 }));
      paramMap.next(convertToParamMap({ id: '8' }));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(fixture.componentInstance.relatedTabs()[0]!.scope).toEqual({ userGroupId: 8 });
    });

    it('declares no tab at all before the record lands', () => {
      configure(
        '7',
        throwError(() => ({ statusCode: 404, message: 'x' }) as ApiError),
      );
      expect(fixture.componentInstance.relatedTabs()).toEqual([]);
    });
  });
});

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
