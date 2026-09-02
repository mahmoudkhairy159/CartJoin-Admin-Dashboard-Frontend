import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRole } from '@domain/models/tenant-role.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantPermissionsApiService } from '../../services/tenant-permissions-api.service';
import { TenantRolesApiService } from '../../services/tenant-roles-api.service';
import { TenantRoleDetailComponent } from './tenant-role-detail.component';

describe('TenantRoleDetailComponent', () => {
  let fixture: ComponentFixture<TenantRoleDetailComponent>;
  let rolesApi: { show: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
  let grants: Set<string>;

  beforeEach(async () => {
    rolesApi = { show: vi.fn(() => of(role())), destroy: vi.fn(() => of(undefined)) };
    grants = new Set(['tenant-roles.show', 'tenant-roles.update', 'tenant-roles.destroy']);
    await TestBed.configureTestingModule({
      imports: [TenantRoleDetailComponent],
      providers: [
        provideRouter([{ path: 'tenant-roles', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantRolesApiService, useValue: rolesApi },
        { provide: TenantPermissionsApiService, useValue: { catalogue: () => of(PERMISSIONS) } },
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
            paramMap: of(convertToParamMap({ id: '2' })),
          },
        },
      ],
    }).compileComponents();
  });

  it('renders role fields and granted permissions without inventing an owning tenant', () => {
    fixture = TestBed.createComponent(TenantRoleDetailComponent);
    fixture.detectChanges();
    const value = text();
    expect(value).toContain('Support');
    expect(value).toContain('Handles tickets');
    expect(value).toContain('3');
    expect(value).toContain('Show orders');
    expect(value).not.toContain('tenantRoles.detail.fields.tenant');
    expect(fixture.nativeElement.querySelector('app-status-chip')).not.toBeNull();
  });

  it('renders not-found on 404 without navigating or ending the session', () => {
    rolesApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'Not found' })),
    );
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantRoleDetailComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantRoles.detail.notFound.title');
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
  });

  it('hides detail mutations for view-only access', () => {
    grants = new Set(['tenant-roles.show']);
    fixture = TestBed.createComponent(TenantRoleDetailComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="edit-tenant-role-2"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="delete-tenant-role-2"]')).toBeNull();
  });

  it('renders the new icon hero and keeps loaded role content mounted during refresh', () => {
    const refresh = new Subject<TenantRole | null>();
    fixture = TestBed.createComponent(TenantRoleDetailComponent);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('.app-detail-header .ri-user-settings-line'),
    ).not.toBeNull();
    rolesApi.show.mockReturnValueOnce(refresh);
    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('.app-detail-header')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-info-card')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.app-detail-page')?.getAttribute('aria-busy')).toBe(
      'true',
    );

    refresh.next(role());
    refresh.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

const PERMISSIONS = [
  {
    slug: 'orders',
    label: 'Orders',
    permissions: [{ key: 'orders.show', label: 'Show orders' }],
  },
] as const;

function role(): TenantRole {
  return {
    id: 2,
    name: 'Support',
    description: 'Handles tickets',
    permission_type: TenantRolePermissionType.CUSTOM,
    permissions: ['orders.show'],
    admins_count: 3,
    created_at: '2026-08-21T00:00:00Z',
    updated_at: '2026-08-21T00:00:00Z',
    translations: [],
  };
}
