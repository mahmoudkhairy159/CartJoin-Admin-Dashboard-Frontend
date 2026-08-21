import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { Administrator } from '@domain/models/admin.model';
import { Tenant } from '@domain/models/tenant.model';
import { ToastService } from '@core/notifications/toast.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantsApiService } from '../../services/tenants-api.service';
import { TenantDetailComponent } from './tenant-detail.component';

describe('TenantDetailComponent', () => {
  let fixture: ComponentFixture<TenantDetailComponent>;
  let tenantsApi: {
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
  };
  let dialog: {
    open: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '7' }));
    tenantsApi = {
      show: vi.fn(() => of(tenantDetail(7))),
      destroy: vi.fn(() => of(undefined)),
      toggleActive: vi.fn(() => of(undefined)),
    };
    dialog = {
      open: vi.fn(() => ({
        afterClosed: () => of(true),
      })),
    };

    await TestBed.configureTestingModule({
      imports: [TenantDetailComponent],
      providers: [
        provideRouter([{ path: 'tenants', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantsApiService, useValue: tenantsApi },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(TENANT_PERMISSIONS));
  });

  it('renders identity, contact details, type, active state, user count and timestamps', () => {
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('Acme 7');
    expect(rendered).toContain('acme-7');
    expect(rendered).toContain('ops@acme7.com');
    expect(rendered).toContain('+201234567890');
    expect(rendered).toContain('tenants.type.RETAILER');
    expect(rendered).toContain('tenants.status.active');
    expect(rendered).toContain('tenants.detail.fields.usersCount');
    expect(rendered).toContain('2026');
  });

  it('renders the slug and both locale names from the detail payload', () => {
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('tenants.detail.fields.slug');
    expect(rendered).toContain('tenants.detail.names');
    expect(rendered).toContain('أكمي');

    // The Arabic name is isolated so it renders LTR-safely inside an English
    // page and vice versa.
    const arabic = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('bdi'),
    ).find((element) => element.textContent?.trim() === 'أكمي');
    expect(arabic?.getAttribute('dir')).toBe('rtl');
  });

  it('renders no pre-filled trading-hours or owners data panels (D-003)', () => {
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    // Blind editors are linked from the detail hero; nothing is pre-filled
    // from a read the platform does not supply.
    expect(query('[data-testid="tenant-working-hours-7"]')).not.toBeNull();
    expect(query('[data-testid="tenant-owners-7"]')).not.toBeNull();
    expect(renderedHasWorkingHoursReadPanel()).toBe(false);
  });

  it('renders an Overview tab carrying the previous detail content (US3)', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([...TENANT_PERMISSIONS, BRANCHES_SHOW]),
    );
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="tenant-detail-tabs"]')).not.toBeNull();
    expect(text()).toContain('tenants.tabs.overview');
    expect(text()).toContain('tenants.tabs.branches');
    expect(text()).toContain('tenants.detail.contact');
    expect(text()).toContain('ops@acme7.com');
  });

  it('renders the not-found state on a 404 without navigating, erroring, or ending the session', () => {
    tenantsApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'Not found.' })),
    );
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([TENANTS_SHOW_PERMISSION]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    expect(query('app-not-found-state')).not.toBeNull();
    expect(text()).toContain('tenants.detail.notFound.title');
    expect(query('app-error-state')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('leaves every mutating detail control absent for a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([TENANTS_SHOW_PERMISSION]));

    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="edit-tenant-7"]')).toBeNull();
    expect(query('[data-testid="toggle-tenant-active-7"]')).toBeNull();
    expect(query('[data-testid="delete-tenant-7"]')).toBeNull();
  });

  it('shows permitted detail actions for an operator holding update and destroy', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        TENANTS_SHOW_PERMISSION,
        TENANTS_UPDATE_PERMISSION,
        TENANTS_DESTROY_PERMISSION,
      ]),
    );

    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="edit-tenant-7"]')).not.toBeNull();
    expect(query('[data-testid="toggle-tenant-active-7"]')).not.toBeNull();
    expect(query('[data-testid="delete-tenant-7"]')).not.toBeNull();
  });

  it('dispatches delete only after the typed name matches the tenant exactly', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="delete-tenant-7"]') as HTMLElement | null)?.click();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'tenants.delete.title',
          prompt: 'tenants.delete.prompt',
          expectedValue: 'Acme 7',
          confirmLabel: 'tenants.actions.delete',
        }),
      }),
    );
    expect(tenantsApi.destroy).toHaveBeenCalledWith(7);
    expect(navigate).toHaveBeenCalledWith(['/tenants']);
  });

  it('sends no delete request when the typed-name confirmation is dismissed', () => {
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="delete-tenant-7"]') as HTMLElement | null)?.click();

    expect(tenantsApi.destroy).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('confirms a state flip naming the tenant and its resulting state before any request', () => {
    tenantsApi.toggleActive.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'tenants.statusActions.toggle.title',
          body: 'tenants.statusActions.toggle.body',
          bodyParams: { name: 'Acme 7', state: 'tenants.status.inactive' },
          confirmLabel: 'tenants.actions.toggleActive',
        }),
      }),
    );
    expect(tenantsApi.toggleActive).toHaveBeenCalledWith(7);
  });

  it('sends no request when the flip confirmation is dismissed', () => {
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(tenantsApi.toggleActive).not.toHaveBeenCalled();
    expect(tenantsApi.show).toHaveBeenCalledTimes(1);
  });

  it('keeps the displayed state unchanged until the flip resolves, then reloads', () => {
    const flip = new Subject<void | undefined>();
    tenantsApi.toggleActive.mockReturnValueOnce(flip);
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(text()).toContain('tenants.status.active');
    expect(tenantsApi.show).toHaveBeenCalledTimes(1);

    flip.next(undefined);
    fixture.detectChanges();

    expect(tenantsApi.show).toHaveBeenCalledTimes(2);
  });

  it('retains the prior state and surfaces the message when the flip is refused', () => {
    tenantsApi.toggleActive.mockReturnValueOnce(
      throwError(() => ({ statusCode: 400, message: 'tenant::app.tenants.toggle_failed' })),
    );
    const toastError = vi
      .spyOn(TestBed.inject(ToastService), 'error')
      .mockImplementation(() => undefined);
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(toastError).toHaveBeenCalledWith('tenant::app.tenants.toggle_failed');
    expect(text()).toContain('tenants.status.active');
    expect(tenantsApi.show).toHaveBeenCalledTimes(1);
    expect(session.isAuthenticated()).toBe(true);
  });

  it('disables the flip control while the request is in flight', () => {
    tenantsApi.toggleActive.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    // Material renders the switch itself as a button[role="switch"]; the
    // disabled state lands on that element, not on a checkbox input.
    const switchButton = query('[data-testid="toggle-tenant-active-7"] button');
    expect((switchButton as HTMLButtonElement | null)?.disabled).toBe(true);
  });

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function renderedHasWorkingHoursReadPanel(): boolean {
    // A read panel would list day names or slot times; editor links alone do not.
    return Boolean(
      fixture.nativeElement.querySelector('[data-testid="working-hours-read-panel"]'),
    );
  }
});

const TENANTS_SHOW_PERMISSION = 'tenants.show' satisfies PermissionKey;
const TENANTS_UPDATE_PERMISSION = 'tenants.update' satisfies PermissionKey;
const TENANTS_DESTROY_PERMISSION = 'tenants.destroy' satisfies PermissionKey;
const BRANCHES_SHOW = 'tenant-branches.show' satisfies PermissionKey;
const TENANT_PERMISSIONS = [
  TENANTS_SHOW_PERMISSION,
  TENANTS_UPDATE_PERMISSION,
  TENANTS_DESTROY_PERMISSION,
] as const satisfies readonly PermissionKey[];

function tenantDetail(id: number): Tenant {
  return {
    id,
    code: `acme-${id}`,
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    image_url: null,
    name: `Acme ${id}`,
    slug: `acme-${id}`,
    created_at: '2026-08-01T09:12:44+00:00',
    users_count: 4,
    email: `ops@acme${id}.com`,
    phone: '+201234567890',
    updated_at: '2026-08-02T09:12:44+00:00',
    translations: [
      { locale: 'en', name: `Acme ${id}`, slug: `acme-${id}` },
      { locale: 'ar', name: 'أكمي', slug: 'اكمی' },
    ],
  };
}

function adminWithPermissions(permissions: readonly PermissionKey[]): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin_1',
    phone: '+201234567890',
    birth_date: null,
    name: 'Admin 1',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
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
