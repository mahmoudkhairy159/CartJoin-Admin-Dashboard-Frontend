import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { ShippingProviderFormComponent } from './shipping-provider-form.component';

describe('ShippingProviderFormComponent', () => {
  let fixture: ComponentFixture<ShippingProviderFormComponent>;
  let component: ShippingProviderFormComponent;
  let api: {
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
    show: ReturnType<typeof vi.fn>;
  };
  let navigate: ReturnType<typeof vi.fn>;

  function build(params: Record<string, string> = {}): void {
    api = {
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
      show: vi.fn(() =>
        of({
          id: 7,
          code: 'manual',
          name: 'Manual carrier',
          status: 0,
          supports_labels: 1,
          supports_tracking: 0,
          created_at: '2026-01-01T00:00:00+00:00',
          updated_at: '2026-01-01T00:00:00+00:00',
        }),
      ),
    };
    navigate = vi.fn();

    TestBed.configureTestingModule({
      imports: [ShippingProviderFormComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(params)),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        { provide: Router, useValue: { navigate } },
        { provide: ShippingProvidersApiService, useValue: api },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: I18nService,
          useValue: { instant: (key: string) => key, catalogueVersion: signal(0) },
        },
      ],
    });

    fixture = TestBed.createComponent(ShippingProviderFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('refuses to submit without a required code or name', () => {
    build();

    component.submit();

    expect(component.form.controls.code.hasError('required')).toBe(true);
    expect(component.form.controls.name.hasError('required')).toBe(true);
    expect(api.createRecord).not.toHaveBeenCalled();
  });

  it('sends a trimmed code/name and every flag as 0|1 on create', () => {
    build();

    component.form.setValue({
      code: '  manual  ',
      name: '  Manual carrier  ',
      status: true,
      supports_labels: false,
      supports_tracking: true,
    });
    component.submit();

    expect(api.createRecord).toHaveBeenCalledTimes(1);
    const [payload] = api.createRecord.mock.calls[0]!;
    expect(payload).toEqual({
      code: 'manual',
      name: 'Manual carrier',
      status: 1,
      supports_labels: 0,
      supports_tracking: 1,
    });
  });

  it('never puts the id in the update body', () => {
    build({ id: '7' });

    component.form.setValue({
      code: 'manual',
      name: 'Manual carrier v2',
      status: true,
      supports_labels: true,
      supports_tracking: true,
    });
    component.submit();

    expect(api.updateRecord).toHaveBeenCalledTimes(1);
    const [id, payload] = api.updateRecord.mock.calls[0]!;
    expect(id).toBe(7);
    expect(Object.keys(payload as object)).toEqual([
      'code',
      'name',
      'status',
      'supports_labels',
      'supports_tracking',
    ]);
  });

  it('maps loaded 0|1 tinyints onto the toggle/checkboxes', () => {
    build({ id: '7' });

    expect(component.form.controls.status.value).toBe(false);
    expect(component.form.controls.supports_labels.value).toBe(true);
    expect(component.form.controls.supports_tracking.value).toBe(false);
  });

  it('navigates back to the list on success — write responses are message-only, no model to patch with', () => {
    build();

    component.form.setValue({
      code: 'manual',
      name: 'Manual carrier',
      status: true,
      supports_labels: false,
      supports_tracking: false,
    });
    component.submit();

    expect(navigate).toHaveBeenCalledWith(['/shipping-providers']);
  });

  it('shows the not-found state when the record disappears on load', () => {
    build();
    api.show.mockReturnValue(throwError(() => ({ statusCode: 404 }) as ApiError));

    component.recordId.set(7);
    component.reload();

    expect(component.status()).toBe('not-found');
  });

  /** SHIPPROV-OPEN-2: update on an unknown id after a successful GET returns 500, not 404. */
  it('treats a 500 on update (after a successful load) as vanished, not a crash', () => {
    build({ id: '7' });
    api.updateRecord.mockReturnValue(
      throwError(() => ({ statusCode: 500, message: 'Failed to update.' }) as ApiError),
    );

    component.form.setValue({
      code: 'manual',
      name: 'Manual carrier',
      status: true,
      supports_labels: false,
      supports_tracking: false,
    });
    component.submit();

    expect(component.status()).toBe('not-found');
  });

  it('maps a 422 code conflict onto the code field', () => {
    build();
    api.createRecord.mockReturnValue(
      throwError(
        () =>
          ({
            statusCode: 422,
            message: 'Validation failed',
            errors: { code: ['The code has already been taken.'] },
          }) as ApiError,
      ),
    );

    component.form.setValue({
      code: 'manual',
      name: 'Manual carrier',
      status: true,
      supports_labels: false,
      supports_tracking: false,
    });
    component.submit();

    expect(component.form.controls.code.getError('api')).toBe(
      'The code has already been taken.',
    );
  });

  it('guards navigation only while the form is dirty', () => {
    build();

    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.controls.name.setValue('Manual carrier');
    component.form.controls.name.markAsDirty();

    expect(component.hasUnsavedChanges()).toBe(true);
  });
});
