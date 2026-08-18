import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { RoleDetail } from '@domain/models/role.model';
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
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '2' }));
    rolesApi = {
      show: vi.fn(() => of(roleDetail(2))),
      destroy: vi.fn(() => of(undefined)),
    };
    permissionsApi = {
      catalogue: vi.fn(() => of([])),
    };

    await TestBed.configureTestingModule({
      imports: [RoleDetailComponent],
      providers: [
        provideRouter([{ path: 'roles', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: RolesApiService, useValue: rolesApi },
        { provide: PermissionsApiService, useValue: permissionsApi },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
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
    rolesApi.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'Not found.' })));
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

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

const ROLES_SHOW_PERMISSION = 'roles.show' satisfies PermissionKey;
const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;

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
