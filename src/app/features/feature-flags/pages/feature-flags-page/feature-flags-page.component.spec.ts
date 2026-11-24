import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { FEATURE_FLAG_PERMISSIONS } from '../../feature-flags.permissions';
import {
  FeatureFlag,
  FeatureFlagPage,
  FeatureFlagsApiService,
} from '../../services/feature-flags-api.service';
import { FeatureFlagsPageComponent } from './feature-flags-page.component';

/** `noUncheckedIndexedAccess` is on; every spec here works on a seeded list. */
const firstFlag = (component: FeatureFlagsPageComponent): FeatureFlag => {
  const [first] = component.flags();
  if (!first) {
    throw new Error('expected at least one feature flag');
  }
  return first;
};

describe('FeatureFlagsPageComponent', () => {
  let fixture: ComponentFixture<FeatureFlagsPageComponent>;
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  const api = {
    all: vi.fn<() => Observable<FeatureFlagPage | undefined>>(),
    update: vi.fn<(key: string, payload: unknown) => Observable<FeatureFlag | undefined>>(),
  };

  const flag = (overrides: Partial<FeatureFlag> = {}): FeatureFlag => ({
    id: 1,
    key: 'checkout.split_tender',
    display_name: 'Split tender checkout',
    tenant_id: null,
    scope: 'platform',
    is_enabled: false,
    updated_at: '2026-09-04T10:00:00+00:00',
    ...overrides,
  });

  const create = (): FeatureFlagsPageComponent => {
    fixture = TestBed.createComponent(FeatureFlagsPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  /** mat-slide-toggle renders a `button[role="switch"]`, not a checkbox input. */
  const toggleSwitch = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector(
      'mat-slide-toggle button[role="switch"]',
    ) as HTMLButtonElement;

  beforeEach(() => {
    toast.success.mockClear();
    toast.error.mockClear();
    api.all.mockReset();
    api.update.mockReset();
    api.all.mockReturnValue(of(flagPage([flag()])));

    TestBed.configureTestingModule({
      imports: [NoopAnimationsModule],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: FeatureFlagsApiService, useValue: api },
        { provide: ToastService, useValue: toast },
        // The tenant badge falls back to the session-wide TenantLookup.
        { provide: TenantsApiService, useValue: { listDropdown: () => of({ items: [] }) } },
      ],
    });

    signInWith([FEATURE_FLAG_PERMISSIONS.show, FEATURE_FLAG_PERMISSIONS.manage]);
  });

  it('renders each flag with its key, scope and per-scope counts', () => {
    api.all.mockReturnValue(
      of(
        flagPage([
          flag(),
          flag({ id: 2, key: 'loyalty.tiers', tenant_id: 7, scope: 'tenant', is_enabled: true }),
        ]),
      ),
    );

    const component = create();

    expect(component.status()).toBe('ready');
    expect(component.flagStats()).toEqual({ total: 2, enabled: 1, platform: 1, tenant: 1 });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('checkout.split_tender');
    expect(text).toContain('loyalty.tiers');
  });

  it('shows the error state and retries the load', () => {
    api.all.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError),
    );

    const component = create();

    expect(component.status()).toBe('error');
    expect(component.loadError()).toBe('Boom');

    api.all.mockReturnValueOnce(of(flagPage([flag()])));
    component.reload();
    fixture.detectChanges();

    expect(component.status()).toBe('ready');
  });

  it('replaces the row with the server copy on a successful flip', () => {
    api.update.mockReturnValue(
      of(flag({ is_enabled: true, updated_at: '2026-09-05T00:00:00+00:00' })),
    );

    const component = create();
    component.toggle(firstFlag(component), true);
    fixture.detectChanges();

    expect(api.update).toHaveBeenCalledWith(flag(), true);
    expect(firstFlag(component).is_enabled).toBe(true);
    expect(firstFlag(component).updated_at).toBe('2026-09-05T00:00:00+00:00');
    expect(toast.success).toHaveBeenCalledWith('featureFlags.updated');
    expect(component.isSaving(firstFlag(component).id)).toBe(false);
  });

  /**
   * The regression this component had: the switch moves itself on click, so
   * leaving the model untouched meant a rejected flip left the row rendering the
   * opposite of the truth. The optimistic write makes the revert a real binding
   * change the switch honours.
   */
  it('reverts the row and the rendered switch when the flip is rejected', () => {
    api.update.mockReturnValue(
      throwError(() => ({ statusCode: 422, message: 'Not allowed' }) as ApiError),
    );

    const component = create();
    expect(toggleSwitch().getAttribute('aria-checked')).toBe('false');

    component.toggle(firstFlag(component), true);
    fixture.detectChanges();

    expect(firstFlag(component).is_enabled).toBe(false);
    expect(toggleSwitch().getAttribute('aria-checked')).toBe('false');
    expect(toast.error).toHaveBeenCalledWith('Not allowed');
    expect(component.isSaving(firstFlag(component).id)).toBe(false);
  });

  it('reports a 5xx with the server copy rather than leaking the raw message', () => {
    api.update.mockReturnValue(
      throwError(() => ({ statusCode: 500, message: 'SQLSTATE[42S02]' }) as ApiError),
    );

    const component = create();
    component.toggle(firstFlag(component), true);

    expect(toast.error).toHaveBeenCalledWith('errors.server');
  });

  it('ignores a second flip while the first is still in flight', () => {
    api.update.mockReturnValue(new Observable<FeatureFlag | undefined>(() => {}));

    const component = create();
    component.toggle(firstFlag(component), true);
    component.toggle(firstFlag(component), false);

    expect(api.update).toHaveBeenCalledTimes(1);
    expect(component.isSaving(firstFlag(component).id)).toBe(true);
  });

  it('keeps a tenant row target and rejects a mismatched platform response', () => {
    const tenantFlag = flag({ id: 2, scope: 'tenant', tenant_id: 7 });
    api.all.mockReturnValue(of(flagPage([tenantFlag])));
    api.update.mockReturnValue(of(flag({ is_enabled: true })));

    const component = create();
    component.toggle(firstFlag(component), true);

    expect(api.update).toHaveBeenCalledWith(tenantFlag, true);
    expect(firstFlag(component)).toEqual(tenantFlag);
    expect(toast.error).toHaveBeenCalledWith('featureFlags.scopeMismatch');
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.all).toHaveBeenCalledTimes(2);
  });

  it('shows retired values without rendering an interactive switch', () => {
    const legacyFlag = flag({
      id: 2,
      scope: 'tenant',
      tenant_id: 7,
      deprecated: true,
      status: 'retired',
      writable: false,
    });
    api.all.mockReturnValue(of(flagPage([legacyFlag])));
    api.update.mockReturnValue(of({ ...legacyFlag, is_enabled: true }));

    const component = create();
    component.toggle(firstFlag(component), true);

    expect(fixture.nativeElement.querySelector('mat-slide-toggle')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('featureFlags.deprecated');
    expect(fixture.nativeElement.textContent).toContain('featureFlags.archivedOff');
    expect(api.update).not.toHaveBeenCalled();
    expect(firstFlag(component).is_enabled).toBe(legacyFlag.is_enabled);
  });

  it('disables every switch and refuses to write without the manage permission', () => {
    signInWith([FEATURE_FLAG_PERMISSIONS.show]);

    const component = create();

    expect(component.readOnly()).toBe(true);
    expect(toggleSwitch().disabled).toBe(true);

    component.toggle(firstFlag(component), true);
    expect(api.update).not.toHaveBeenCalled();
  });

  it('renders the empty state when the platform has no persisted flags', () => {
    api.all.mockReturnValue(of(flagPage([])));

    const component = create();

    expect(component.status()).toBe('ready');
    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
  });
});

function flagPage(items: FeatureFlag[]): FeatureFlagPage {
  return {
    items,
    pagination: {
      total: items.length,
      current_page: 1,
      last_page: 1,
      per_page: 20,
      from: 1,
      to: items.length,
    },
  };
}
