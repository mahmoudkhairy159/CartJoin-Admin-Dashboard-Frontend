import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { User } from '@domain/models/user.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { UsersApiService } from '../../services/users-api.service';
import { UserDetailComponent } from './user-detail.component';

describe('UserDetailComponent', () => {
  let fixture: ComponentFixture<UserDetailComponent>;
  let usersApi: {
    show: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let grants: Set<string>;

  beforeEach(async () => {
    usersApi = {
      show: vi.fn(() => of(user())),
      toggleActive: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    grants = new Set([
      'users.show',
      'users.update',
      'users.destroy',
      'admins.show',
      'tenants.show',
    ]);
    const paramMap = convertToParamMap({ id: '4' });
    await TestBed.configureTestingModule({
      imports: [UserDetailComponent],
      providers: [
        provideRouter([{ path: 'users', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: UsersApiService, useValue: usersApi },
        { provide: MatDialog, useValue: { open: vi.fn(() => ({ afterClosed: () => of(true) })) } },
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

  it('renders the account, tenant, sign-in and timeline sections from the shared row shape', () => {
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    const value = text();
    expect(value).toContain('users.detail.account');
    expect(value).toContain('users.detail.tenant');
    expect(value).toContain('users.detail.signIn');
    expect(value).toContain('users.detail.timeline');
    expect(value).toContain('Jane Shopper');
    expect(value).toContain('jane_doe');
    expect(value).toContain('Acme');
    expect(value).toContain('+201234567890');
    expect(value).toContain('users.status.unverified');
    expect(fixture.nativeElement.querySelector('bdi[dir="ltr"]')).not.toBeNull();
  });

  it('renders not-found on 404 without ending the session', () => {
    usersApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'Not found' })),
    );
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(text()).toContain('users.detail.notFound.title');
  });

  it('renders an error state with the server message on non-404 failures', () => {
    usersApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.status()).toBe('error');
    expect(text()).toContain('users.detail.error.title');
  });

  it('offers the explicit toggle action for permitted actors and gates it for view-only ones', () => {
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    expect(
      actionQuery('[data-testid="toggle-user-active-4"]', fixture.nativeElement),
    ).not.toBeNull();
    expect(actionQuery('[data-testid="delete-user-4"]', fixture.nativeElement)).not.toBeNull();

    fixture.componentInstance.confirmToggleActive(fixture.componentInstance.user()!);
    expect(usersApi.toggleActive).toHaveBeenCalledWith(4);

    fixture.destroy();
    grants = new Set(['users.show']);
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    expect(actionQuery('[data-testid="toggle-user-active-4"]', fixture.nativeElement)).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="edit-user-4"]')).toBeNull();
    expect(actionQuery('[data-testid="delete-user-4"]', fixture.nativeElement)).toBeNull();
  });

  it('offers restore only while the account carries a self-delete marker', () => {
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    expect(actionQuery('[data-testid="restore-user-4"]', fixture.nativeElement)).toBeNull();

    usersApi.show.mockReturnValueOnce(
      of({ ...user(), deleted_by_user_at: '2026-08-20T00:00:00Z' }),
    );
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    expect(actionQuery('[data-testid="restore-user-4"]', fixture.nativeElement)).not.toBeNull();
    expect(text()).toContain('users.status.selfDeleted');
  });

  it('returns to the tenant-scoped list after a confirmed delete', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    fixture.componentInstance.confirmDelete(fixture.componentInstance.user()!);
    expect(usersApi.destroy).toHaveBeenCalledWith(4);
    expect(navigate).toHaveBeenCalledWith(['/users'], { queryParams: { tenantId: 7 } });
  });

  it('maps locale codes to display names and falls back to the raw code', () => {
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.languageLabel('en')).toBe('appearance.languageEnglish');
    expect(fixture.componentInstance.languageLabel('fr')).toBe('fr');
    expect(fixture.componentInstance.languageLabel(null)).toBe('users.detail.emptyValue');
  });

  /**
   * The backend now emits `created_by` / `updated_by` as
   * `{type, id, name, email, image_url}`: the shared actor treatment renders
   * the name with the muted `#id` and links the admin morph, and never
   * prints the raw morph `type` string.
   */
  it('renders the audit actors through the shared actor reference', () => {
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();

    const blocks = [...fixture.nativeElement.querySelectorAll('app-actor-reference')];
    expect(blocks.length).toBe(2);
    const creator = blocks[0]!;
    expect(creator.querySelector('a')?.getAttribute('href')).toBe('/admins/1');
    expect(creator.textContent).toContain('Platform Creator');
    expect(creator.textContent).toContain('#1');
    expect(creator.textContent).not.toContain('admin');

    // The tenant reference in the tenant card carries the same treatment.
    const tenantLinks = [
      ...fixture.nativeElement.querySelectorAll('.col-xxl-6 dd app-entity-link'),
    ];
    expect(
      tenantLinks.some(
        (link) => link.textContent?.includes('Acme') && link.textContent?.includes('#7'),
      ),
    ).toBe(true);
  });

  it('shows the empty placeholder when the audit actors are absent', () => {
    usersApi.show.mockReturnValueOnce(of(user({ created_by: null, updated_by: null })));
    fixture = TestBed.createComponent(UserDetailComponent);
    fixture.detectChanges();

    const blocks = [...fixture.nativeElement.querySelectorAll('app-actor-reference')];
    expect(blocks.length).toBe(2);
    expect(blocks[0]!.textContent).toContain('users.detail.emptyValue');
    expect(blocks[0]!.querySelector('a')).toBeNull();
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function user(overrides: Partial<User> = {}): User {
  return {
    id: 4,
    name: 'Jane Shopper',
    username: 'jane_doe',
    phone: '+201234567890',
    email: 'jane@example.com',
    is_active: 1,
    blocked: 0,
    tenant_id: 7,
    deleted_by_user_at: null,
    login_attempts: 0,
    last_failed_login_at: null,
    verified_at: null,
    image_url: null,
    preferable_language: 'en',
    dark_mode: 0,
    registered_from: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-08-01T00:00:00Z',
    last_login_at: null,
    tenant: { id: 7, name: 'Acme', email: null, image_url: null },
    created_by: {
      type: 'admin',
      id: 1,
      name: 'Platform Creator',
      email: 'creator@example.com',
      image_url: null,
    },
    updated_by: {
      type: 'admin',
      id: 2,
      name: 'Platform Editor',
      email: 'editor@example.com',
      image_url: null,
    },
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
