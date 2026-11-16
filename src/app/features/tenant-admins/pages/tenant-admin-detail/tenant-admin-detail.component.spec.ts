import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantAdminsApiService } from '../../services/tenant-admins-api.service';
import { TenantAdminDetailComponent } from './tenant-admin-detail.component';

describe('TenantAdminDetailComponent', () => {
  let fixture: ComponentFixture<TenantAdminDetailComponent>;
  let adminsApi: {
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    deactivate: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
  };
  let grants: Set<string>;

  beforeEach(async () => {
    adminsApi = {
      show: vi.fn(() => of(admin())),
      destroy: vi.fn(() => of(undefined)),
      deactivate: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
    };
    grants = new Set([
      'tenant-admins.show',
      'tenant-admins.update',
      'tenant-admins.destroy',
      'admins.show',
    ]);
    const paramMap = convertToParamMap({ id: '3' });
    await TestBed.configureTestingModule({
      imports: [TenantAdminDetailComponent],
      providers: [
        provideRouter([{ path: 'tenant-admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantAdminsApiService, useValue: adminsApi },
        {
          provide: PermissionService,
          useValue: {
            has: (_role: unknown, permission: string) => grants.has(permission),
            hasAny: (_role: unknown, permissions: string | readonly string[]) =>
              (Array.isArray(permissions) ? permissions : [permissions]).some((permission) =>
                grants.has(permission),
              ),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            paramMap: of(paramMap),
            snapshot: { paramMap },
          },
        },
      ],
    }).compileComponents();
  });

  it('renders the full profile, owning tenant, address, verification and sign-in history', () => {
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();
    const value = text();
    expect(value).toContain('+201001001001');
    expect(value).toContain('support.agent');
    expect(value).toContain('12 Market Street');
    expect(value).toContain('tenantAdmins.status.verified');
    expect(value).toContain('2');
    expect(value).toContain('Acme');
    expect(value).toContain('Platform Creator');
    expect(value).toContain('tenantAdmins.status.owner');
    expect(fixture.nativeElement.querySelector('bdi[dir="ltr"]')).not.toBeNull();
  });

  it('renders not-found on 404 without navigating or signing out', () => {
    adminsApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'Not found' })),
    );
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantAdmins.detail.notFound.title');
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
  });

  it('gates mutually exclusive restore, deactivate, and activate actions on backend permissions', () => {
    grants = new Set(['tenant-admins.show', 'tenant-admins.update']);
    adminsApi.show.mockReturnValueOnce(
      of(admin({ deleted_by_user_at: '2026-08-20T00:00:00Z', is_active: 0 })),
    );
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();
    expect(
      actionQuery('[data-testid="restore-tenant-admin-3"]', fixture.nativeElement),
    ).not.toBeNull();
    expect(
      actionQuery('[data-testid="deactivate-tenant-admin-3"]', fixture.nativeElement),
    ).toBeNull();
    expect(actionQuery('[data-testid="delete-tenant-admin-3"]', fixture.nativeElement)).toBeNull();

    fixture.destroy();
    grants = new Set(['tenant-admins.show', 'tenant-admins.destroy']);
    adminsApi.show.mockReturnValueOnce(of(admin({ deleted_by_user_at: null, is_active: 1 })));
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();
    expect(actionQuery('[data-testid="restore-tenant-admin-3"]', fixture.nativeElement)).toBeNull();
    expect(
      actionQuery('[data-testid="deactivate-tenant-admin-3"]', fixture.nativeElement),
    ).not.toBeNull();
    expect(
      actionQuery('[data-testid="activate-tenant-admin-3"]', fixture.nativeElement),
    ).toBeNull();
    expect(
      actionQuery('[data-testid="delete-tenant-admin-3"]', fixture.nativeElement),
    ).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="edit-tenant-admin-3"]')).toBeNull();

    fixture.destroy();
    adminsApi.show.mockReturnValueOnce(of(admin({ deleted_by_user_at: null, is_active: 0 })));
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();
    expect(
      actionQuery('[data-testid="activate-tenant-admin-3"]', fixture.nativeElement),
    ).not.toBeNull();
    expect(
      actionQuery('[data-testid="deactivate-tenant-admin-3"]', fixture.nativeElement),
    ).toBeNull();
    expect(actionQuery('[data-testid="restore-tenant-admin-3"]', fixture.nativeElement)).toBeNull();
  });

  it('keeps the loaded administrator content mounted while a refresh is pending', () => {
    const refresh = new Subject<TenantAdmin | null>();
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();
    adminsApi.show.mockReturnValueOnce(refresh);

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('.app-detail-header')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-info-card')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.app-detail-page')?.getAttribute('aria-busy')).toBe(
      'true',
    );

    refresh.next(admin());
    refresh.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  /**
   * The audit card renders through the shared actor treatment: name + muted
   * `#id`, linked to the actor's own detail route — and the raw morph `type`
   * string (or a PHP FQCN) never reaches the screen.
   */
  it('renders the audit actors through the shared actor reference, never the raw type', () => {
    adminsApi.show.mockReturnValueOnce(
      of(
        admin({
          created_by: { id: 1, name: 'Platform Creator', type: 'admin' },
          updated_by: null,
        }),
      ),
    );
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();

    const blocks = [...fixture.nativeElement.querySelectorAll('app-actor-reference')];
    expect(blocks.length).toBe(2);
    const creator = blocks[0]!;
    expect(creator.querySelector('a')?.getAttribute('href')).toBe('/admins/1');
    expect(creator.textContent).toContain('Platform Creator');
    expect(creator.textContent).toContain('#1');
    // The second actor is absent: the empty placeholder renders, unlinked.
    expect(blocks[1]!.textContent).toContain('tenantAdmins.detail.emptyValue');
    expect(blocks[1]!.querySelector('a')).toBeNull();
    // The old hand-rolled block printed "(admin · #1)" — the type is gone.
    expect(text()).not.toContain('(admin');
  });

  it('reduces a raw FQCN actor type to a plain reference without printing the class name', () => {
    adminsApi.show.mockReturnValueOnce(
      of(
        admin({
          created_by: { id: 5, name: 'Sara', type: 'Modules\\User\\App\\Models\\User' },
        }),
      ),
    );
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();

    expect(text()).not.toContain('Modules\\');
    expect(text()).toContain('Sara');
    expect(text()).toContain('#5');
  });

  it('renders the address geography by name, not by identifier', () => {
    adminsApi.show.mockReturnValueOnce(
      of(
        admin({
          address: {
            type: TenantAdminAddressType.WORK,
            phone: '+201002002002',
            address: '12 Market Street',
            latitude: null,
            longitude: null,
            city_id: 77,
            state_id: 34,
            country_id: 12,
            country_name: 'Egypt',
            state_name: 'Cairo Governorate',
            city_name: 'Cairo',
            postal_code: '12345',
          },
        }),
      ),
    );
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="tenant-admin-geography"]')
        ?.textContent,
    ).toContain('Egypt / Cairo Governorate / Cairo');
    expect(text()).not.toContain('12 / 34 / 77');
  });

  it('falls back to the empty placeholder when no geography resolved', () => {
    // The default fixture stores no geography at all.
    fixture = TestBed.createComponent(TenantAdminDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.geographyLabel()).toBeNull();
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

export function admin(overrides: Partial<TenantAdmin> = {}): TenantAdmin {
  return {
    id: 3,
    tenant_id: 7,
    role_id: 2,
    name: 'Support Agent',
    email: 'support@example.com',
    username: 'support.agent',
    phone: '+201001001001',
    birth_date: '1990-01-01',
    image_url: null,
    is_active: 1,
    blocked: 0,
    is_owner: 1,
    email_verified_at: '2026-01-01T00:00:00Z',
    phone_verified_at: null,
    deleted_by_user_at: null,
    last_login_at: '2026-08-21T00:00:00Z',
    last_failed_login_at: '2026-08-20T00:00:00Z',
    login_attempts: 2,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-08-21T00:00:00Z',
    address: {
      type: TenantAdminAddressType.WORK,
      phone: '+201002002002',
      address: '12 Market Street',
      latitude: null,
      longitude: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: '12345',
    },
    role: {
      id: 2,
      name: 'Support',
      description: null,
      permission_type: TenantRolePermissionType.CUSTOM,
      admins_count: 4,
    },
    tenant: {
      id: 7,
      code: 'ACME',
      type: TenantTypeEnum.RETAILER,
      is_active: 1,
      email: 'ops@acme.test',
      phone: '+201000000000',
      image_url: null,
      name: 'Acme',
      slug: 'acme',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-08-21T00:00:00Z',
    },
    created_by: { id: 1, name: 'Platform Creator', type: 'admin' },
    updated_by: { id: 2, name: 'Platform Editor', type: 'admin' },
    ...overrides,
  };
}

function actionQuery(selector: string, root: HTMLElement): Element | null {
  const inline = root.querySelector(selector);
  if (inline) return inline;
  const trigger = root.querySelector<HTMLButtonElement>('.app-detail-header__overflow > button');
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
