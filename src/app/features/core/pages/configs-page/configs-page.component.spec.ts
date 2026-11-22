import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CoreConfigMap } from '../../models/core-config.models';
import { CoreConfigApiService } from '../../services/core-config-api.service';
import { ConfigsPageComponent } from './configs-page.component';

const CONFIGS: CoreConfigMap = {
  title_en: {
    key: 'title_en',
    type: 'string',
    value: 'Marketplace',
    validation: ['nullable', 'string'],
    section: 'general',
    display_name: 'Title (EN)',
  },
  auth_user_phone_login_enabled: {
    key: 'auth_user_phone_login_enabled',
    type: 'boolean',
    // The registry hands booleans back as the string "0", not the number 0.
    value: '0',
    validation: ['nullable', 'in:1,0'],
    section: 'general',
    display_name: 'Customer phone login',
  },
};

describe('ConfigsPageComponent', () => {
  let fixture: ComponentFixture<ConfigsPageComponent>;
  let component: ConfigsPageComponent;
  let api: {
    getConfigs: ReturnType<typeof vi.fn>;
    saveConfigs: ReturnType<typeof vi.fn>;
    invalidate: ReturnType<typeof vi.fn>;
  };
  let canUpdate: boolean;

  function build(): void {
    api = {
      getConfigs: vi.fn(() => of(structuredClone(CONFIGS))),
      saveConfigs: vi.fn(() => of(undefined)),
      invalidate: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [ConfigsPageComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CoreConfigApiService, useValue: api },
        { provide: SessionStore, useValue: { admin: signal({ role: {} }) } },
        { provide: PermissionService, useValue: { has: () => canUpdate } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: I18nService,
          useValue: { instant: (key: string) => key, catalogueVersion: signal(0) },
        },
      ],
    });

    fixture = TestBed.createComponent(ConfigsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('maps every registry entry into the settings form', () => {
    canUpdate = true;
    build();

    expect(component.entries().map((entry) => entry.key)).toEqual([
      'title_en',
      'auth_user_phone_login_enabled',
    ]);
  });

  it('binds a boolean config sent as the string "0" to an off toggle', () => {
    canUpdate = true;
    build();

    const form = fixture.debugElement.query(
      (node) => node.name === 'app-settings-form',
    ).componentInstance;

    // "0" is truthy as a string — without normalization the toggle reads on.
    expect(form.form.get('auth_user_phone_login_enabled').value).toBe(false);
  });

  it('renders read-only and disables the form without configs.update', () => {
    canUpdate = false;
    build();

    expect(component.readOnly()).toBe(true);
    expect(fixture.nativeElement.querySelector('.alert-warning')).not.toBeNull();
    // No save/reset row at all when the administrator cannot write.
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).toBeNull();
  });

  it('refuses to save while read-only even if a patch is handed to it', () => {
    canUpdate = false;
    build();

    component.save({ title_en: 'Changed' });

    expect(api.saveConfigs).not.toHaveBeenCalled();
  });

  it('sends only the dirty keys and reports unsaved changes until saved', () => {
    canUpdate = true;
    build();

    const form = fixture.debugElement.query(
      (node) => node.name === 'app-settings-form',
    ).componentInstance;
    form.form.get('title_en').setValue('Renamed');
    form.form.get('title_en').markAsDirty();
    fixture.detectChanges();

    expect(component.hasUnsavedChanges()).toBe(true);

    component.save(form.dirtyPatch());

    expect(api.saveConfigs).toHaveBeenCalledWith({ title_en: 'Renamed' }, null);
    expect(component.hasUnsavedChanges()).toBe(false);
  });
});
