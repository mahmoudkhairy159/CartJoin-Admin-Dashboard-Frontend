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
  let confirmImport: ReturnType<typeof vi.fn>;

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
    confirmImport = vi.fn(() => of(true));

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
        { provide: MatDialog, useValue: { open: vi.fn(() => ({ afterClosed: confirmImport })) } },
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

    expect(settingsApi.show).toHaveBeenCalledWith(42, expect.any(Function));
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
      null,
    );
    expect(settingsApi.update.mock.calls[0]?.[1]).not.toHaveProperty('timezone');
    expect(settingsApi.update.mock.calls[0]?.[1]).not.toHaveProperty('tenant_id');
  });

  it('keeps unscoped shipping region controls disabled after reloading editable settings', () => {
    createComponent();
    const component = fixture.componentInstance;
    const form = component.form.controls;
    expect(form.shipping_origin_city_id.enabled).toBe(true);
    settingsApi.show.mockReturnValueOnce(
      of({
        ...settingsDetail(),
        shipping_origin_country_id: null,
        shipping_origin_state_id: null,
        shipping_origin_city_id: null,
      }),
    );
    component.reload();
    TestBed.tick();

    expect(form.shipping_origin_country_id.enabled).toBe(true);
    expect(form.shipping_origin_state_id.disabled).toBe(true);
    expect(form.shipping_origin_city_id.disabled).toBe(true);
  });

  it('disables editing when the actor only has show permission', () => {
    permissions.has.mockReturnValue(false);
    createComponent();

    expect(fixture.componentInstance.canManage()).toBe(false);
    expect(fixture.componentInstance.form.disabled).toBe(true);
    expect(text()).toContain('tenantSettings.form.readOnly');

    const form = fixture.nativeElement.querySelector(
      'form.tenant-settings__form',
    ) as HTMLFormElement;
    form.requestSubmit();
    expect(settingsApi.update).not.toHaveBeenCalled();
  });

  it('ignores submission while the settings form is disabled even for a manager', () => {
    createComponent();
    fixture.componentInstance.form.disable();
    fixture.componentInstance.save();
    expect(settingsApi.update).not.toHaveBeenCalled();
  });

  it('imports by cloning another tenant after confirmation', () => {
    createComponent();

    fixture.componentInstance.importForm.patchValue({ mode: 'clone', source_tenant_id: 7 });
    fixture.componentInstance.confirmImport();

    expect(settingsApi.importSnapshot).toHaveBeenCalledWith(42, { source_tenant_id: 7 }, null);
  });

  it('reviews a versioned snapshot and imports just the edited, typed settings after approval', async () => {
    createComponent();
    const component = fixture.componentInstance;
    component.importForm.controls.mode.setValue('snapshot');
    await component.readSnapshot(
      snapshotFile(
        JSON.stringify({
          version: 1,
          source_tenant_id: 70,
          settings: { return_window_days: 30, allow_guest_checkout: false },
        }),
      ),
    );
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const days = root.querySelector<HTMLInputElement>(
      'fieldset[formgroupname="settings"] input[formcontrolname="return_window_days"]',
    )!;
    expect(days.value).toBe('30');
    expect(text()).toContain('settings.json');
    expect(root.querySelector('textarea[formcontrolname="snapshot"]')).toBeNull();
    days.value = '45';
    days.dispatchEvent(new Event('input'));

    confirmImport.mockReturnValueOnce(of(false));
    component.confirmImport();
    expect(settingsApi.importSnapshot).not.toHaveBeenCalled();
    expect(component.snapshotReview()).not.toBeNull();

    component.confirmImport();
    expect(settingsApi.importSnapshot).toHaveBeenCalledWith(
      42,
      {
        version: 1,
        settings: { return_window_days: 45, allow_guest_checkout: false },
      },
      null,
    );
    expect(component.snapshotReview()).toBeNull();
  });

  it('updates an invalid file review without clearing the settings when the API rejects a value', async () => {
    createComponent();
    const component = fixture.componentInstance;
    component.importForm.controls.mode.setValue('snapshot');

    await component.readSnapshot(snapshotFile('{"settings":[]}'));
    expect(component.snapshotFileError()?.message).toBe(
      'tenantSettings.import.errors.invalidShape',
    );
    expect(component.snapshotReview()).toBeNull();
    component.confirmImport();
    expect(settingsApi.importSnapshot).not.toHaveBeenCalled();

    await component.readSnapshot(
      snapshotFile('{"wallet_spend_limit_percent":25,"shipping_origin_city_id":2}'),
    );
    fixture.detectChanges();
    expect(component.snapshotFileError()).toBeNull();
    settingsApi.importSnapshot.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'Validation error',
        errors: { 'settings.shipping_origin_city_id': ['Choose a valid city.'] },
      })),
    );
    component.confirmImport();
    expect(component.importFieldError('settings.shipping_origin_city_id')).toBe(
      'Choose a valid city.',
    );
    expect(component.snapshotReview()?.fileName).toBe('settings.json');

    component.importForm.controls.settings.get('shipping_origin_city_id')?.setValue(3);
    component.confirmImport();
    expect(settingsApi.importSnapshot).toHaveBeenLastCalledWith(
      42,
      {
        settings: { wallet_spend_limit_percent: 25, shipping_origin_city_id: 3 },
      },
      null,
    );
  });

  it('ignores a file that finishes reading after the destination store changes', async () => {
    createComponent();
    const component = fixture.componentInstance;
    component.importForm.controls.mode.setValue('snapshot');
    let finishReading!: (text: string) => void;
    const fileText = new Promise<string>((resolve) => {
      finishReading = resolve;
    });
    const reading = component.readSnapshot(snapshotFile(fileText));

    paramMap$.next(convertToParamMap({ id: '43' }));
    finishReading('{"allow_guest_checkout":true}');
    await reading;

    expect(component.snapshotReview()).toBeNull();
    expect(component.snapshotReading()).toBe(false);
    expect(component.importForm.controls.mode.value).toBe('clone');
    expect(settingsApi.importSnapshot).not.toHaveBeenCalled();
  });

  it('imports the default locale from exported settings', async () => {
    createComponent();
    const component = fixture.componentInstance;
    component.importForm.controls.mode.setValue('snapshot');
    await component.readSnapshot(snapshotFile('{"settings":{"default_locale":"ar"}}'));
    expect(component.importForm.controls.settings.get('default_locale')?.value).toBe('ar');

    component.confirmImport();
    expect(settingsApi.importSnapshot).toHaveBeenCalledWith(
      42,
      {
        settings: { default_locale: 'ar' },
      },
      null,
    );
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

function snapshotFile(text: string | Promise<string>): File {
  const file = new File([], 'settings.json', { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(text) });
  return file;
}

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
