import { signal } from '@angular/core';
import { convertToParamMap, ActivatedRoute, Router } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ColorLookupService } from '../../services/color-lookup.service';
import { ColorsApiService } from '../../services/colors-api.service';
import { ColorFormComponent } from './color-form.component';

describe('ColorFormComponent', () => {
  let fixture: ComponentFixture<ColorFormComponent>;
  let component: ColorFormComponent;
  let api: {
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
    show: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    api = {
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
      show: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [ColorFormComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({})) },
        },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ColorsApiService, useValue: api },
        { provide: ColorLookupService, useValue: { invalidate: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: I18nService,
          useValue: { instant: (key: string) => key, catalogueVersion: signal(0) },
        },
      ],
    });

    fixture = TestBed.createComponent(ColorFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('rejects non-hex color codes before submitting', () => {
    component.form.setValue({
      en: { title: 'Sunset orange' },
      ar: { title: 'برتقالي الغروب' },
      code: 'not-a-color',
    });

    component.submit();

    expect(component.form.controls.code.hasError('pattern')).toBe(true);
    expect(api.createRecord).not.toHaveBeenCalled();
  });
});
