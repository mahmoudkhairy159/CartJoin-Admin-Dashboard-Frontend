import { RelatedListTab } from '@shared/utils/related-list';
import { ADMIN_PERMISSIONS } from '@features/admins/admins.permissions';
import { Component, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { FilterSpec, positiveIntegerQueryValue } from '@shared/utils/list-query';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabGroup,
  DetailTabsComponent,
} from './detail-tabs.component';

const TABS: readonly DetailTabDescriptor[] = [
  { id: 'overview', labelKey: 'tabs.overview', icon: 'ri-information-line' },
  {
    id: 'admins',
    labelKey: 'tabs.admins',
    icon: 'ri-team-line',
    permission: 'admins.show',
    count: 3,
  },
];

@Component({
  standalone: true,
  imports: [DetailTabsComponent, DetailTabContentDirective],
  template: `
    <app-detail-tabs
      [relatedTabs]="relatedTabs()"
      [tabs]="tabs"
      [groups]="groups()"
      [filterSpecs]="filterSpecs"
      testId="detail-tabs-test"
    >
      <ng-template appDetailTabContent="overview">
        <div data-testid="overview-body">Overview</div>
      </ng-template>
      <ng-template appDetailTabContent="admins">
        <div data-testid="admins-body">Admins</div>
      </ng-template>
    </app-detail-tabs>
  `,
})
class DetailTabsHostComponent {
  readonly tabs = TABS;
  readonly groups = signal<readonly DetailTabGroup[]>([]);
  readonly relatedTabs = signal<readonly RelatedListTab[]>([]);
  readonly filterSpecs: readonly FilterSpec<object>[] = [{ tenantId: positiveIntegerQueryValue }];
}

describe('DetailTabsComponent', () => {
  let fixture: ComponentFixture<DetailTabsHostComponent>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let actorRole: ReturnType<typeof signal<{ permissions: readonly string[] } | null>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({ tab: 'admins' }));
    actorRole = signal<{ permissions: readonly string[] } | null>(null);

    await TestBed.configureTestingModule({
      imports: [DetailTabsHostComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamMap$.asObservable() },
        },
        {
          provide: SessionStore,
          useValue: { admin: computed(() => (actorRole() ? { role: actorRole() } : null)) },
        },
        {
          provide: PermissionService,
          useValue: {
            has: (role: { permissions: readonly string[] } | null, permission: string) =>
              role?.permissions.includes(permission) ?? false,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DetailTabsHostComponent);
  });

  it('loads a related component only after its permitted tab is selected', async () => {
    const load = vi.fn(async () => RelatedStubComponent);
    fixture.componentInstance.relatedTabs.set([
      {
        id: 'related',
        labelKey: 'Related',
        icon: 'ri-list-check',
        permission: ADMIN_PERMISSIONS.show,
        scope: { roleId: 7 },
        filters: {},
        load,
      },
    ]);
    queryParamMap$.next(convertToParamMap({ tab: 'related' }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(load).not.toHaveBeenCalled();
    expect(tabs().selectedTabId()).toBe('overview');
    actorRole.set({ permissions: [ADMIN_PERMISSIONS.show] });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(load).toHaveBeenCalledOnce();
    expect(query('[data-testid="related-body"]')).not.toBeNull();
  });

  it('resolves a deep link when its permission arrives asynchronously', () => {
    fixture.detectChanges();
    expect(
      tabs()
        .visibleTabs()
        .map((tab) => tab.id),
    ).toEqual(['overview']);
    expect(tabs().selectedTabId()).toBe('overview');

    actorRole.set({ permissions: ['admins.show'] });
    fixture.detectChanges();
    fixture.detectChanges();

    expect(
      tabs()
        .visibleTabs()
        .map((tab) => tab.id),
    ).toEqual(['overview', 'admins']);
    expect(tabs().selectedTabId()).toBe('admins');
    expect(tabs().selectedTabIndex()).toBe(1);
    expect(query('[data-testid="admins-body"]')).not.toBeNull();
    expect(text()).toContain('3');
  });

  it('writes the stable id and clears generic plus caller filter query params', () => {
    actorRole.set({ permissions: ['admins.show'] });
    queryParamMap$.next(convertToParamMap({}));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();

    tabs().selectTab(1);

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: {
        page: null,
        per_page: null,
        search: null,
        sortBy: null,
        sortDirection: null,
        tenantId: null,
        tab: 'admins',
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('falls back to the first visible id for unknown or unauthorized values', () => {
    fixture.detectChanges();
    expect(tabs().selectedTabId()).toBe('overview');

    queryParamMap$.next(convertToParamMap({ tab: 'unknown' }));
    expect(tabs().selectedTabId()).toBe('overview');
  });

  it('resolves grouped deep links after permission restoration and hides empty groups', async () => {
    fixture.componentInstance.groups.set([
      { id: 'overview', labelKey: 'Overview', tabIds: ['overview'] },
      { id: 'people', labelKey: 'People', tabIds: ['admins'] },
      { id: 'empty', labelKey: 'Empty', tabIds: ['denied'] },
    ]);
    fixture.detectChanges();
    expect(
      tabs()
        .visibleGroups()
        .map((g) => g.id),
    ).toEqual(['overview']);
    actorRole.set({ permissions: [ADMIN_PERMISSIONS.show] });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(tabs().selectedGroupIndex()).toBe(1);
    expect(query('[data-testid="admins-body"]')).not.toBeNull();
    expect(
      tabs()
        .visibleGroups()
        .map((g) => g.id),
    ).toEqual(['overview', 'people']);
  });

  it('group selection writes the original tab id and preserves the query reset', () => {
    actorRole.set({ permissions: [ADMIN_PERMISSIONS.show] });
    fixture.componentInstance.groups.set([
      { id: 'overview', labelKey: 'Overview', tabIds: ['overview'] },
      { id: 'people', labelKey: 'People', tabIds: ['admins'] },
    ]);
    queryParamMap$.next(convertToParamMap({}));
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    tabs().selectGroup(1);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ tab: 'admins', page: null, tenantId: null }),
        queryParamsHandling: 'merge',
      }),
    );
  });

  function tabs(): DetailTabsComponent {
    return fixture.debugElement.query(By.directive(DetailTabsComponent)).componentInstance;
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

@Component({ template: '<div data-testid="related-body">Related rows</div>' })
class RelatedStubComponent {}
