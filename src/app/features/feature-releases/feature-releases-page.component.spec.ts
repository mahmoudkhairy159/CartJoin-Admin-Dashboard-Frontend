import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ToastService } from '@core/notifications/toast.service';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { FeatureRelease, FeatureReleasesApiService } from './feature-releases-api.service';
import { FeatureReleasesPageComponent } from './feature-releases-page.component';

describe('Feature releases operator page', () => {
  const initial: FeatureRelease = {
    key: 'flash-sales.buyer',
    label: 'Flash sale buyer rollout',
    description: '',
    enabled: true,
    percentage: 100,
    tenant_ids: [],
    owner: null,
    expires_at: null,
    expired: false,
    source: 'legacy_snapshot',
    deployment_override: 'off',
    revision: 0,
  };

  function create(canWrite = true) {
    const api = {
      get: vi.fn().mockReturnValue(of(initial)),
      preview: vi.fn().mockReturnValue(of(undefined)),
      update: vi.fn().mockReturnValue(of(initial)),
    };
    TestBed.configureTestingModule({
      providers: [
        provideTranslateStub(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: FeatureReleasesApiService, useValue: api },
        {
          provide: PermissionService,
          useValue: {
            has: (_role: unknown, permission: string) => canWrite && permission !== 'tenants.show',
          },
        },
        { provide: SessionStore, useValue: { admin: () => ({ role: {} }) } },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: TenantLookup, useValue: { nameFor: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(FeatureReleasesPageComponent);
    return { api, fixture, component: fixture.componentInstance };
  }

  it('previews unsaved candidates and keeps local edits on revision conflicts', () => {
    const { component, api } = create();
    component.form.patchValue({ percentage: 25, reason: 'Begin pilot' });
    component.addTenant(12);
    component.tenantToPreview.setValue(12);
    component.dryRun();

    expect(api.preview).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ percentage: 25, tenant_ids: [12] }),
    );
    component.save();
    expect(api.update).not.toHaveBeenCalled();
    expect(component.error()).toBe('featureReleases.invalid');

    component.form.patchValue({ owner: 'Operations', expiry: '2099-01-01T09:00:00' });
    api.update.mockReturnValueOnce(throwError(() => ({ statusCode: 409 })));
    component.save();

    expect(api.update).toHaveBeenCalledWith(
      expect.objectContaining({ owner: 'Operations', percentage: 25 }),
      'Begin pilot',
      0,
    );
    expect(component.conflict()).toBe(true);
    expect(component.form.controls.owner.value).toBe('Operations');
    expect(component.hasUnsavedChanges()).toBe(true);
  });

  it('keeps saved policy read-only without manage permission', () => {
    const { component, api } = create(false);
    component.form.patchValue({ enabled: false, reason: 'Stop release' });
    component.addTenant(12);
    component.save();

    expect(component.release()?.deployment_override).toBe('off');
    expect(component.tenantIds()).toEqual([]);
    expect(api.update).not.toHaveBeenCalled();
  });
});
