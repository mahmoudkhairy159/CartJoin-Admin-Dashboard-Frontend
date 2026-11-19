import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { CurrencyLookupService } from '../../services/currency-lookup.service';

@Component({
  selector: 'app-currency-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntitySelectComponent, FormsModule, ReactiveFormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CurrencySelectComponent),
      multi: true,
    },
  ],
  template: `
    <app-entity-select
      #picker
      [label]="label()"
      [placeholder]="placeholder()"
      [required]="required()"
      [source]="source"
      [selectedOptionHint]="selectedOptionHint()"
    />
  `,
})
export class CurrencySelectComponent implements ControlValueAccessor {
  private readonly lookup = inject(CurrencyLookupService);
  private readonly picker = viewChild(EntitySelectComponent);
  private readonly writtenId = signal<number | null>(null);
  private readonly currencyCodes = toSignal(this.lookup.codes().pipe(catchError(() => of(null))), {
    initialValue: null,
  });
  readonly selectedOptionHint = computed(() => {
    const id = this.writtenId();
    const code = id === null ? undefined : this.currencyCodes()?.get(id);
    return id !== null && code ? { id, name: code } : null;
  });
  private pendingDisabled = false;

  readonly label = input('currencies.select.label');
  readonly placeholder = input('currencies.select.placeholder');
  readonly required = input(false);

  readonly source: EntitySelectSource = (query) => this.lookup.activeCurrencies(query);

  writeValue(value: number | null): void {
    this.writtenId.set(value);
    setTimeout(() => this.picker()?.writeValue(this.writtenId()));
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.picker()?.registerOnChange(fn);
    queueMicrotask(() => this.picker()?.registerOnChange(fn));
  }

  registerOnTouched(fn: () => void): void {
    this.picker()?.registerOnTouched(fn);
    queueMicrotask(() => this.picker()?.registerOnTouched(fn));
  }

  setDisabledState(isDisabled: boolean): void {
    this.pendingDisabled = isDisabled;
    this.picker()?.setDisabledState(isDisabled);
    queueMicrotask(() => {
      const current = this.picker();
      current?.setDisabledState(this.pendingDisabled);
      if (this.writtenId() !== null) {
        current?.writeValue(this.writtenId());
      }
    });
  }
}
