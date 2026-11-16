import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { Paginated } from '@core/models/paginated.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator, AdministratorListItem } from '@domain/models/admin.model';
import { RoleDetail } from '@domain/models/role.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { RolesApiService } from '../../services/roles-api.service';
import { RoleDetailComponent } from './role-detail.component';

describe('RoleDetailComponent', () => {
  let fixture: ComponentFixture<RoleDetailComponent>;
  let rolesApi: {
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let permissionsApi: {
    catalogue: ReturnType<typeof vi.fn>;
  };
  let adminsApi: {
    list: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '2' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    rolesApi = {
      show: vi.fn(() => of(roleDetail(2))),
      destroy: vi.fn(() => of(undefined)),
    };
    permissionsApi = {
      catalogue: vi.fn(() => of([])),
    };
    adminsApi = {
      list: vi.fn(() => of(adminsPage())),
    };

    await TestBed.configureTestingModule({
      imports: [RoleDetailComponent],
      providers: [
        provideRouter([{ path: 'roles', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: RolesApiService, useValue: rolesApi },
        { provide: PermissionsApiService, useValue: permissionsApi },
        { provide: AdminsApiService, useValue: adminsApi },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();
  });

  it('leaves every mutating detail control absent for a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));

    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="edit-role-2"]')).toBeNull();
    expect(query('[data-testid="delete-role-2"]')).toBeNull();
  });

  it('shows granted and ungranted permissions in a readonly module matrix', () => {
    permissionsApi.catalogue.mockReturnValueOnce(
      of([
        {
          slug: 'roles',
          label: 'Role management',
          permissions: [
            { key: ROLES_SHOW_PERMISSION, label: 'View roles' },
            { key: ROLES_UPDATE_PERMISSION, label: 'Update roles' },
          ],
        },
      ]),
    );
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));
    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();
    const matrix = fixture.nativeElement.querySelector('app-permission-matrix') as HTMLElement;
    const checks = Array.from(
      matrix.querySelectorAll<HTMLInputElement>('.permission-matrix__permissions input'),
    );
    expect(matrix.textContent).toContain('Role management');
    expect(checks.map((check) => check.checked)).toEqual([true, false]);
    expect(checks.every((check) => check.disabled)).toBe(true);
  });

  it('shows permitted role detail actions', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        ROLES_SHOW_PERMISSION,
        ROLES_UPDATE_PERMISSION,
        ROLES_DESTROY_PERMISSION,
      ]),
    );

    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="edit-role-2"]')).not.toBeNull();
    expect(query('[data-testid="delete-role-2"]')).not.toBeNull();
  });

  it('renders the not-found state on a 404 without navigating, erroring, or ending the session', () => {
    rolesApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'Not found.' })),
    );
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();

    expect(query('app-not-found-state')).not.toBeNull();
    expect(text()).toContain('roles.detail.notFound.title');
    expect(text()).toContain('roles.detail.notFound.description');
    expect(query('app-error-state')).toBeNull();
    expect(text()).not.toContain('roles.detail.error.title');
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('defaults to the details tab and does not fetch the role admins until it is opened', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ROLES_SHOW_PERMISSION, ADMINS_SHOW_PERMISSION]),
    );

    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="role-detail-tabs"]')).not.toBeNull();
    expect(query('[data-testid="role-admins-tab"]')).toBeNull();
    expect(adminsApi.list).not.toHaveBeenCalled();
  });

  it('loads the role admins from /admins?roleId= when the admins tab is selected', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ROLES_SHOW_PERMISSION, ADMINS_SHOW_PERMISSION]),
    );

    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();

    queryParamMap$.next(convertToParamMap({ tab: 'admins' }));
    // One pass moves the tab group's selection; a second instantiates the
    // deferred matTabContent whose component owns the admins fetch.
    fixture.detectChanges();
    fixture.detectChanges();

    expect(adminsApi.list).toHaveBeenCalledWith({ roleId: 2, page: 1, per_page: 10 });
    expect(query('[data-testid="role-admin-detail-11"]')).not.toBeNull();
  });

  it('hides the admins tab from an actor who cannot list administrators', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));

    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();

    queryParamMap$.next(convertToParamMap({ tab: 'admins' }));
    fixture.detectChanges();

    expect(adminsApi.list).not.toHaveBeenCalled();
    expect(query('[data-testid="role-admins-tab"]')).toBeNull();
  });

  it('keeps the loaded hero and tab body mounted while a refresh is pending', () => {
    const refresh = new Subject<RoleDetail | null>();
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));
    fixture = TestBed.createComponent(RoleDetailComponent);
    fixture.detectChanges();
    rolesApi.show.mockReturnValueOnce(refresh);

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(query('.app-detail-header')).not.toBeNull();
    expect(query('[data-testid="role-detail-tabs"]')).not.toBeNull();
    expect(query('.app-detail-page')?.getAttribute('aria-busy')).toBe('true');

    refresh.next(roleDetail(2));
    refresh.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  function query(selector: string): Element | null {
    const inline = fixture.nativeElement.querySelector(selector) as Element | null;
    if (inline) return inline;
    const trigger = fixture.nativeElement.querySelector(
      '.app-detail-header__overflow > button',
    ) as HTMLButtonElement | null;
    if (trigger?.getAttribute('aria-expanded') === 'false') {
      trigger.click();
      TestBed.tick();
    }
    return (
      document
        .getElementById(trigger?.getAttribute('aria-controls') ?? '')
        ?.querySelector(selector) ?? null
    );
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

const ROLES_SHOW_PERMISSION = 'roles.show' satisfies PermissionKey;
const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;

function adminsPage(): Paginated<AdministratorListItem> {
  return {
    items: [
      {
        id: 11,
        email: 'member@example.com',
        username: 'member',
        phone: '+201001001002',
        name: 'Member',
        is_active: 1,
        blocked: 0,
        image_url: null,
        created_at: '2026-08-17T00:00:00.000000Z',
        updated_at: '2026-08-17T00:00:00.000000Z',
        role: {
          id: 2,
          name: 'Role 2',
          description: null,
          permission_type: RolePermissionType.CUSTOM,
          permissions: [ROLES_SHOW_PERMISSION],
          admins_count: 1,
        },
      },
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

function roleDetail(id: number): RoleDetail {
  return {
    id,
    name: `Role ${id}`,
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: [ROLES_SHOW_PERMISSION],
    admins_count: 0,
    translations: [],
  };
}

function adminWithPermissions(permissions: readonly PermissionKey[]): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin',
    phone: '+201001001001',
    birth_date: null,
    name: 'Admin',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-17T00:00:00.000000Z',
    updated_at: '2026-08-17T00:00:00.000000Z',
    role: {
      id: 99,
      name: 'Operator',
      description: null,
      permission_type: RolePermissionType.CUSTOM,
      permissions: [...permissions],
      admins_count: 1,
    },
  };
}
