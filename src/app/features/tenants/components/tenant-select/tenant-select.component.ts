import {
  ChangeDetectionStrategy,
  Component,
  forwardRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';

import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { TenantsApiService } from '../../services/tenants-api.service';

@Component({
  selector: 'app-tenant-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntitySelectComponent, FormsModule, ReactiveFormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TenantSelectComponent),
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
    />
  `,
})
export class TenantSelectComponent implements ControlValueAccessor {
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly picker = viewChild(EntitySelectComponent);
  private pendingValue: number | null = null;
  private pendingDisabled = false;

  readonly label = input('tenants.select.label');
  readonly placeholder = input('tenants.select.placeholder');
  readonly required = input(false);

  readonly source: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);

  writeValue(value: number | null): void {
    this.pendingValue = value;
    setTimeout(() => this.picker()?.writeValue(this.pendingValue));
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
      if (this.pendingValue !== null) {
        current?.writeValue(this.pendingValue);
      }
    });
  }
}
