import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { BranchAddressType } from '@domain/enums/branch-address-type';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { Role } from '@domain/models/role.model';
import { TenantBranch } from '@domain/models/tenant-branch.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { TenantBranchDetailComponent } from './tenant-branch-detail.component';

describe('TenantBranchDetailComponent', () => {
  let fixture: ComponentFixture<TenantBranchDetailComponent>;
  let branchesApi: {
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    removalPreview: ReturnType<typeof vi.fn>;
  };
  let dialog: {
    open: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '4' }));
    branchesApi = {
      show: vi.fn(() => of(branchDetail(4))),
      destroy: vi.fn(() => of(undefined)),
      removalPreview: vi.fn(() => of({ can_delete: true, blockers: {} })),
    };
    dialog = {
      open: vi.fn(() => ({
        afterClosed: () => of(true),
      })),
    };

    await TestBed.configureTestingModule({
      imports: [TenantBranchDetailComponent],
      providers: [
        provideRouter([{ path: 'tenant-branches', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantBranchesApiService, useValue: branchesApi },
        { provide: MatDialog, useValue: dialog },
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

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(BRANCH_PERMISSIONS));
  });

  it('renders name, full address with coordinates, owning tenant and audit attribution', () => {
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('Downtown Store');
    expect(rendered).toContain('12 Main St');
    expect(rendered).toContain('30.0444');
    expect(rendered).toContain('31.2357');
    expect(rendered).toContain('Acme Storefront');
    expect(rendered).toContain('Ops Admin');
    expect(rendered).toContain('tenantBranches.detail.fields.createdBy');
    expect(rendered).toContain('tenantBranches.detail.fields.updatedBy');
  });

  it('rounds displayed coordinates without changing the maps destination', () => {
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();
    const coordinates = query('[data-testid="branch-coordinates"]');
    expect(coordinates?.textContent).toContain('30.04440, 31.23570');
    const mapLink = coordinates?.querySelector('a');
    expect(mapLink?.getAttribute('href')).toBe('https://www.google.com/maps?q=30.0444,31.2357');
    expect(mapLink?.getAttribute('rel')).toBe('noopener');
    expect(mapLink?.getAttribute('target')).toBe('_blank');
  });

  it('does not invent missing contact or record dates', () => {
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).not.toContain('tenantBranches.detail.fields.phone');
    expect(rendered).not.toContain('tenantBranches.detail.fields.email');
    expect(rendered).not.toContain('tenantBranches.detail.fields.createdAt');
    expect(rendered).not.toContain('tenantBranches.detail.fields.updatedAt');
    expect(rendered).not.toContain('+201111111111');
    expect(rendered).not.toContain('secret@branch.com');
  });

  it('renders the complete address resource without the removed label field', () => {
    branchesApi.show.mockReturnValueOnce(
      of(
        branchDetail(4, {
          address: {
            ...branchDetail(4).address!,
            type: BranchAddressType.STORE,
            type_label: 'Store',
            translations: {
              en: { address: '12 Main St' },
              ar: { address: '12 Main St' },
            },
            phone: '+202222222222',
            postal_code: '11511',
          },
        }),
      ),
    );
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('Store');
    expect(rendered).toContain('11511');
    expect(rendered).toContain('+202222222222');
    expect(fixture.nativeElement.querySelectorAll('input').length).toBe(0);
  });

  it('renders the not-found state on a 404 without navigating or ending the session', () => {
    branchesApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'Not found.' })),
    );
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([BRANCHES_SHOW_PERMISSION]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    expect(query('app-not-found-state')).not.toBeNull();
    expect(text()).toContain('tenantBranches.detail.notFound.title');
    expect(query('app-error-state')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('leaves every mutating detail control absent for a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([BRANCHES_SHOW_PERMISSION]));

    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="edit-branch-4"]')).toBeNull();
    expect(query('[data-testid="delete-branch-4"]')).toBeNull();
  });

  it('shows permitted detail actions for an operator holding update and destroy', () => {
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        BRANCHES_SHOW_PERMISSION,
        BRANCHES_UPDATE_PERMISSION,
        BRANCHES_DESTROY_PERMISSION,
      ]),
    );

    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="edit-branch-4"]')).not.toBeNull();
    expect(query('[data-testid="delete-branch-4"]')).not.toBeNull();
  });

  it('dispatches delete only after confirm names the branch', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="delete-branch-4"]') as HTMLElement | null)?.click();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'tenantBranches.delete.title',
          body: 'tenantBranches.delete.prompt',
          bodyParams: { name: 'Downtown Store' },
          confirmLabel: 'tenantBranches.actions.delete',
        }),
      }),
    );
    expect(branchesApi.destroy).toHaveBeenCalledWith(4);
    expect(navigate).toHaveBeenCalledWith(['/tenant-branches']);
  });

  it('sends no delete request when confirmation is dismissed', () => {
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="delete-branch-4"]') as HTMLElement | null)?.click();

    expect(branchesApi.destroy).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the loaded branch content mounted while a refresh is pending', () => {
    const refresh = new Subject<TenantBranch | null>();
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();
    branchesApi.show.mockReturnValueOnce(refresh);

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(query('.app-detail-header')).not.toBeNull();
    expect(query('.app-detail-columns')).not.toBeNull();
    expect(query('.app-detail-page')?.getAttribute('aria-busy')).toBe('true');

    refresh.next(branchDetail(4));
    refresh.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  it('renders the address geography by name, not by identifier', () => {
    // The platform resolves country/state/city alongside the ids, so the whole
    // chain renders from the row already fetched — no lookup per identifier.
    branchesApi.show.mockReturnValue(of(branchWithGeography()));
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="branch-geography"]')?.textContent).toContain(
      'Cairo,Cairo Governorate,Egypt',
    );
    expect(text()).not.toContain('12 / 34 / 77');
  });

  it('drops a geography level the platform could not resolve', () => {
    // A stored id whose record has since been deleted loads an empty relation
    // and comes back null. The chain shows what resolved rather than padding
    // the gap with placeholders.
    branchesApi.show.mockReturnValue(of(branchWithGeography({ state: null, city: null })));
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="branch-geography"]')?.textContent?.trim()).toBe('Egypt');
  });

  it('omits the geography row entirely when nothing resolved', () => {
    branchesApi.show.mockReturnValue(of(branchDetail(4)));
    fixture = TestBed.createComponent(TenantBranchDetailComponent);
    fixture.detectChanges();

    expect(query('[data-testid="branch-geography"]')).toBeNull();
  });

  function branchWithGeography(
    geo: Partial<Record<'country' | 'state' | 'city', { id: number; name: string } | null>> = {},
  ): TenantBranch {
    const branch = branchDetail(4);
    return {
      ...branch,
      address: {
        ...branch.address!,
        country_id: 12,
        state_id: 34,
        city_id: 77,
        country: { id: 12, name: 'Egypt' },
        state: { id: 34, name: 'Cairo Governorate' },
        city: { id: 77, name: 'Cairo' },
        ...geo,
      },
    };
  }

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

const BRANCHES_SHOW_PERMISSION = 'tenant-branches.show' satisfies PermissionKey;
const BRANCHES_UPDATE_PERMISSION = 'tenant-branches.update' satisfies PermissionKey;
const BRANCHES_DESTROY_PERMISSION = 'tenant-branches.destroy' satisfies PermissionKey;
const BRANCH_PERMISSIONS = [
  BRANCHES_SHOW_PERMISSION,
  BRANCHES_UPDATE_PERMISSION,
  BRANCHES_DESTROY_PERMISSION,
] as const satisfies readonly PermissionKey[];

function role(permissions: readonly PermissionKey[]): Role {
  return {
    id: 99,
    name: 'Operator',
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: [...permissions],
    admins_count: 1,
  };
}

function branchDetail(id: number, overrides: Partial<TenantBranch> = {}): TenantBranch {
  return {
    id,
    tenant_id: 7,
    name: 'Downtown Store',
    slug: 'downtown-store',
    address: {
      id: 11,
      tenant_id: 7,
      branch_id: id,
      address: '12 Main St',
      translations: {
        en: { address: '12 Main St' },
        ar: { address: '12 Main St' },
      },
      latitude: '30.0444000',
      longitude: '31.2357000',
      type: null,
      type_label: null,
      phone: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: null,
      created_at: '2026-08-01T09:12:44+00:00',
      updated_at: '2026-08-01T09:12:44+00:00',
    },
    tenant: {
      id: 7,
      name: 'Acme Storefront',
      slug: 'acme-storefront',
      email: 'ops@acme.com',
      phone: '+201234567890',
      image_url: null,
    },
    created_by: { id: 1, name: 'Ops Admin', type: 'admin' },
    updated_by: { id: 1, name: 'Ops Admin', type: 'admin' },
    translations: {
      en: { name: 'Downtown Store', slug: 'downtown-store' },
      ar: { name: 'متجر وسط المدينة', slug: 'متجر-وسط-المدينة' },
    },
    ...overrides,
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
    role: role(permissions),
  };
}
