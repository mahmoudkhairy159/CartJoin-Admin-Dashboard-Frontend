import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import {
  provideGeoLookupStub,
  provideCurrencyLookupStub,
} from '../../../../../testing/reference-data.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantSettingDetail } from '../../models/tenant-settings.model';
import { TenantSettingsApiService } from '../../services/tenant-settings-api.service';
import { TenantSettingsEditorComponent } from './tenant-settings-editor.component';

describe('TenantSettingsEditorComponent', () => {
  let fixture: ComponentFixture<TenantSettingsEditorComponent>;
  let settingsApi: {
    show: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    exportSnapshot: ReturnType<typeof vi.fn>;
    importSnapshot: ReturnType<typeof vi.fn>;
  };
  let permissions: { has: ReturnType<typeof vi.fn>; hasAny: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '42' }));
    settingsApi = {
      show: vi.fn(() => of(settingsDetail())),
      update: vi.fn(() => of(undefined)),
      exportSnapshot: vi.fn(() =>
        of({ version: 1, source_tenant_id: 42, exported_at: '2026-08-24T10:00:00Z', settings: {} }),
      ),
      importSnapshot: vi.fn(() => of({ imported_keys: ['return_window_days'] })),
    };
    permissions = { has: vi.fn(() => true), hasAny: vi.fn(() => true) };

    await TestBed.configureTestingModule({
      imports: [TenantSettingsEditorComponent],
      providers: [
        provideRouter([{ path: 'tenants/:id', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        provideGeoLookupStub(),
        provideCurrencyLookupStub(),
        { provide: TenantSettingsApiService, useValue: settingsApi },
        { provide: PermissionService, useValue: permissions },
        { provide: SessionStore, useValue: { admin: () => null, credential: () => null } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TenantsApiService, useValue: { listDropdown: vi.fn(() => of(undefined)) } },
        { provide: MatDialog, useValue: { open: vi.fn(() => ({ afterClosed: () => of(true) })) } },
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

  it('loads a tenant settings row and renders derived read-only values', () => {
    createComponent();

    expect(settingsApi.show).toHaveBeenCalledWith(42);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(text()).toContain('Africa/Cairo');
    expect(text()).toContain('14');
  });

  it('submits only registry-backed writable fields and keeps booleans boolean', () => {
    createComponent();

    fixture.componentInstance.form.patchValue({
      return_window_days: 21,
      allow_guest_checkout: false,
    });
    fixture.componentInstance.form.markAsDirty();
    fixture.componentInstance.save();

    expect(settingsApi.update).toHaveBeenCalledWith(
      42,
      expect.objectContaining({
        return_window_days: 21,
        allow_guest_checkout: false,
        shipping_origin_state_id: 2,
      }),
    );
    expect(settingsApi.update.mock.calls[0]?.[1]).not.toHaveProperty('timezone');
    expect(settingsApi.update.mock.calls[0]?.[1]).not.toHaveProperty('tenant_id');
  });

  it('disables editing when the actor only has show permission', () => {
    permissions.has.mockReturnValue(false);
    createComponent();

    expect(fixture.componentInstance.canManage()).toBe(false);
    expect(fixture.componentInstance.form.disabled).toBe(true);
    expect(text()).toContain('tenantSettings.form.readOnly');
  });

  it('imports by cloning another tenant after confirmation', () => {
    createComponent();

    fixture.componentInstance.importForm.patchValue({ mode: 'clone', source_tenant_id: 7 });
    fixture.componentInstance.confirmImport();

    expect(settingsApi.importSnapshot).toHaveBeenCalledWith(42, { source_tenant_id: 7 });
  });

  it('accepts either a full export envelope or the settings map in pasted JSON', () => {
    createComponent();

    fixture.componentInstance.importForm.patchValue({
      mode: 'snapshot',
      snapshot: JSON.stringify({ version: 1, settings: { return_window_days: 30 } }),
    });
    fixture.componentInstance.confirmImport();

    expect(settingsApi.importSnapshot).toHaveBeenCalledWith(42, {
      version: 1,
      settings: { return_window_days: 30 },
    });
  });

  it('shows not-found on a 404 without treating it as a session failure', () => {
    const notFound: ApiError = { statusCode: 404, message: 'Not found' };
    settingsApi.show.mockReturnValueOnce(throwError(() => notFound));

    createComponent();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(text()).toContain('tenantSettings.notFound.title');
  });

  function createComponent(): void {
    fixture = TestBed.createComponent(TenantSettingsEditorComponent);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function settingsDetail(): TenantSettingDetail {
  return {
    id: 1,
    tenant_id: 42,
    timezone: 'Africa/Cairo',
    tax_rate: 14,
    currency_id: 3,
    shipping_origin_country_id: 65,
    shipping_origin_state_id: 2,
    shipping_origin_city_id: 9,
    allow_guest_checkout: true,
    vendor_marketplace_enabled: true,
    return_window_days: 14,
    vendor_product_auto_publish: false,
    created_by_type: null,
    created_by_id: null,
    updated_by_type: null,
    updated_by_id: null,
    created_at: '2026-08-01T10:00:00Z',
    updated_at: '2026-08-24T10:00:00Z',
  };
}
