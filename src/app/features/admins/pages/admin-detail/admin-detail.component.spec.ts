import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AdminsApiService } from '../../services/admins-api.service';
import { AdminDetailComponent } from './admin-detail.component';

describe('AdminDetailComponent', () => {
  let fixture: ComponentFixture<AdminDetailComponent>;
  let adminsApi: {
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    reactivate: ReturnType<typeof vi.fn>;
    toggleStatus: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '7' }));
    adminsApi = {
      show: vi.fn(() => of(admin(7))),
      destroy: vi.fn(() => of(undefined)),
      reactivate: vi.fn(() => of(undefined)),
      toggleStatus: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [AdminDetailComponent],
      providers: [
        provideRouter([{ path: 'admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: AdminsApiService, useValue: adminsApi },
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
  });

  it('leaves every mutating detail control absent for a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ADMINS_SHOW_PERMISSION]));

    fixture = TestBed.createComponent(AdminDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="edit-admin-7"]')).toBeNull();
    expect(query('[data-testid="toggle-admin-status-7"]')).toBeNull();
    expect(query('[data-testid="delete-admin-7"]')).toBeNull();
    expect(query('[data-testid="deactivate-admin-7"]')).toBeNull();
    expect(query('[data-testid="reactivate-admin-7"]')).toBeNull();
  });

  it('shows permitted admin detail actions', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        ADMINS_SHOW_PERMISSION,
        ADMINS_UPDATE_PERMISSION,
        ADMINS_DESTROY_PERMISSION,
        ADMINS_REACTIVATE_PERMISSION,
      ]),
    );

    fixture = TestBed.createComponent(AdminDetailComponent);
    fixture.detectChanges();

    // Actions render inline; there is no overflow menu to open.
    expect(query('[data-testid="edit-admin-7"]')).not.toBeNull();
    expect(query('[data-testid="toggle-admin-status-7"]')).not.toBeNull();
    expect(query('[data-testid="delete-admin-7"]')).not.toBeNull();
    // Deactivate is not offered anywhere; the fixture admin is active, so
    // reactivate does not apply either.
    expect(query('[data-testid="deactivate-admin-7"]')).toBeNull();
    expect(query('[data-testid="reactivate-admin-7"]')).toBeNull();
  });

  it('drops the duplicated active chip for an actor who has the status switch', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_UPDATE_PERMISSION]),
    );

    fixture = TestBed.createComponent(AdminDetailComponent);
    fixture.detectChanges();

    // Switch present -> one active-state readout (the switch), not two.
    expect(query('[data-testid="toggle-admin-status-7"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('app-status-chip').length).toBe(1);
  });

  it('keeps the active chip for an actor with no status switch', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ADMINS_SHOW_PERMISSION]));

    fixture = TestBed.createComponent(AdminDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="toggle-admin-status-7"]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('app-status-chip').length).toBe(1);
  });

  it('renders the not-found state on a 404 without navigating, erroring, or ending the session', () => {
    adminsApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'Not found.' })),
    );
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([ADMINS_SHOW_PERMISSION]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(AdminDetailComponent);
    fixture.detectChanges();

    expect(query('app-not-found-state')).not.toBeNull();
    expect(text()).toContain('admins.detail.notFound.title');
    expect(text()).toContain('admins.detail.notFound.description');
    expect(query('app-error-state')).toBeNull();
    expect(text()).not.toContain('admins.detail.error.title');
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('keeps the loaded header and body mounted while a refresh is pending', () => {
    const refresh = new Subject<Administrator | null>();
    fixture = TestBed.createComponent(AdminDetailComponent);
    fixture.detectChanges();
    adminsApi.show.mockReturnValueOnce(refresh);

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(query('.app-detail-header')).not.toBeNull();
    expect(query('app-info-card')).not.toBeNull();
    expect(query('.app-detail-page')?.getAttribute('aria-busy')).toBe('true');

    refresh.next(admin(7));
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

const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;
const ADMINS_DESTROY_PERMISSION = 'admins.destroy' satisfies PermissionKey;
const ADMINS_REACTIVATE_PERMISSION = 'admins.reactivate' satisfies PermissionKey;

function admin(id: number): Administrator {
  return {
    id,
    email: `admin${id}@example.com`,
    username: `admin_${id}`,
    phone: '+201234567890',
    birth_date: null,
    name: `Admin ${id}`,
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    role: {
      id: 3,
      name: 'Operations',
      description: null,
      permission_type: RolePermissionType.CUSTOM,
      permissions: [ADMINS_SHOW_PERMISSION],
      admins_count: 1,
    },
  };
}

function adminWithPermissions(permissions: readonly PermissionKey[]): Administrator {
  return {
    ...admin(1),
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
