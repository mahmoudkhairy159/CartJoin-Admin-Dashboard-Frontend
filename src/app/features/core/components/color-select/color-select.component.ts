import { ChangeDetectionStrategy, Component, input, inject } from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';

import {
  EntitySelectComponent,
  EntitySelectQuery,
} from '@shared/components/entity-select/entity-select.component';
import { ColorLookupService } from '../../services/color-lookup.service';

@Component({
  selector: 'app-color-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntitySelectComponent, FormsModule, ReactiveFormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      multi: true,
      useExisting: ColorSelectComponent,
    },
  ],
  template: `
    <app-entity-select
      [label]="label()"
      [placeholder]="placeholder()"
      [required]="required()"
      [source]="source"
      [ngModel]="value"
      (ngModelChange)="setValue($event)"
    />
  `,
})
export class ColorSelectComponent implements ControlValueAccessor {
  private readonly lookup = inject(ColorLookupService);

  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly required = input(false);

  value: number | null = null;
  disabled = false;

  readonly source = (query: EntitySelectQuery) =>
    this.lookup.colors({ title: query.search, per_page: query.per_page });

  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: number | null): void {
    this.value = value;
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  setValue(value: number | null): void {
    this.value = value;
    this.onChange(value);
    this.onTouched();
  }
}
