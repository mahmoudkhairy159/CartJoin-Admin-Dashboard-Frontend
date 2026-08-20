import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Observable, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { setControlApiError } from '@shared/forms/form-errors';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { EntitySelectComponent, EntitySelectQuery } from './entity-select.component';

@Component({
  standalone: true,
  imports: [EntitySelectComponent, ReactiveFormsModule],
  template: `
    <app-entity-select
      label="Role"
      placeholder="Search roles"
      [formControl]="control"
      [source]="source"
    />
  `,
})
class EntitySelectHostComponent {
  readonly control = new FormControl<number | null>(null, Validators.required);
  readonly requests: EntitySelectQuery[] = [];

  source = (query: EntitySelectQuery): Observable<Paginated<DropdownOption> | undefined> => {
    this.requests.push(query);
    return of({
      items: [{ id: 3, name: query.search ? 'Operations' : 'Catalog Manager' }],
      pagination: {
        total: 1,
        per_page: query.per_page,
        current_page: 1,
        last_page: 1,
        from: 1,
        to: 1,
      },
    });
  };
}

describe('EntitySelectComponent', () => {
  let fixture: ComponentFixture<EntitySelectHostComponent>;
  let host: EntitySelectHostComponent;

  beforeEach(async () => {
    vi.useFakeTimers();

    await TestBed.configureTestingModule({
      imports: [EntitySelectHostComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(EntitySelectHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads options from the provided list-dropdown source with per_page=100', () => {
    expect(host.requests).toEqual([{ per_page: 100 }]);
    expect(entitySelect().options()).toEqual([{ id: 3, name: 'Catalog Manager' }]);
  });

  it('passes search to the source instead of filtering client-side', () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;

    input.value = 'ops';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(host.requests).toContainEqual({ search: 'ops', per_page: 100 });
    expect(entitySelect().options()).toEqual([{ id: 3, name: 'Operations' }]);
  });

  it('integrates with a required form control', () => {
    host.control.markAsTouched();
    fixture.detectChanges();

    expect(host.control.hasError('required')).toBe(true);
    expect(textContent()).toContain('validation.required');

    entitySelect().selectOption({ id: 3, name: 'Operations' });
    fixture.detectChanges();

    expect(host.control.value).toBe(3);
    expect(host.control.valid).toBe(true);
  });

  it('renders api errors set on the control from outside the component', () => {
    // A 422 arrives after the operator picked a role, so the control holds a value. Without one the
    // required error would fire and win — `fieldError` resolves `required` ahead of `api`.
    host.control.setValue(3);
    setControlApiError(host.control, 'Role is no longer available');
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    const error = fixture.nativeElement.querySelector('.entity-select__error') as HTMLElement;

    expect(textContent()).toContain('Role is no longer available');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);
  });

  function entitySelect(): EntitySelectComponent {
    return fixture.debugElement.query(By.directive(EntitySelectComponent)).componentInstance;
  }
});

function textContent(): string {
  return document.body.textContent ?? '';
}
