import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ApiError } from '@core/models/api-error.model';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TagLookupService } from '../../services/tag-lookup.service';
import { TagsApiService } from '../../services/tags-api.service';
import { TagFormComponent } from './tag-form.component';

describe('TagFormComponent', () => {
  let fixture: ComponentFixture<TagFormComponent>;
  let component: TagFormComponent;
  let api: {
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
    show: ReturnType<typeof vi.fn>;
  };
  let lookup: { invalidate: ReturnType<typeof vi.fn> };

  function build(params: Record<string, string> = {}): void {
    api = {
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
      show: vi.fn(() =>
        of({
          id: 7,
          name: 'Summer sale',
          is_active: 0,
          created_at: '2026-01-01 00:00:00',
          updated_at: '2026-01-01 00:00:00',
        }),
      ),
    };
    lookup = { invalidate: vi.fn() };

    TestBed.configureTestingModule({
      imports: [TagFormComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap(params)) } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: TagsApiService, useValue: api },
        { provide: TagLookupService, useValue: lookup },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: I18nService,
          useValue: { instant: (key: string) => key, catalogueVersion: signal(0) },
        },
      ],
    });

    fixture = TestBed.createComponent(TagFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('refuses to submit an empty name', () => {
    build();

    component.submit();

    expect(component.form.controls.name.hasError('required')).toBe(true);
    expect(api.createRecord).not.toHaveBeenCalled();
  });

  it('sends a trimmed name and a 0|1 tinyint status on create', () => {
    build();

    component.form.setValue({ name: '  Summer sale  ', is_active: false });
    component.submit();

    expect(api.createRecord).toHaveBeenCalledWith({ name: 'Summer sale', is_active: 0 });
  });

  it('never puts the id in the update body', () => {
    build({ id: '7' });

    component.form.setValue({ name: 'Winter sale', is_active: true });
    component.submit();

    expect(api.updateRecord).toHaveBeenCalledWith(7, { name: 'Winter sale', is_active: 1 });
    const [, body] = api.updateRecord.mock.calls[0] ?? [];
    expect(Object.keys(body ?? {})).toEqual(['name', 'is_active']);
  });

  it('maps a loaded tinyint status onto the toggle', () => {
    build({ id: '7' });

    expect(component.form.controls.is_active.value).toBe(false);
    expect(component.isActive()).toBe(false);
  });

  it('invalidates the dropdown cache after a successful write', () => {
    build();

    component.form.setValue({ name: 'Summer sale', is_active: true });
    component.submit();

    expect(lookup.invalidate).toHaveBeenCalled();
  });

  it('shows the not-found state when the tag disappears', () => {
    build();
    api.show.mockReturnValue(throwError(() => ({ statusCode: 404 }) as ApiError));

    component.recordId.set(7);
    component.reload();

    expect(component.status()).toBe('not-found');
  });

  it('guards navigation only while the form is dirty', () => {
    build();

    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.controls.name.setValue('Summer sale');
    component.form.controls.name.markAsDirty();

    expect(component.hasUnsavedChanges()).toBe(true);
  });
});
