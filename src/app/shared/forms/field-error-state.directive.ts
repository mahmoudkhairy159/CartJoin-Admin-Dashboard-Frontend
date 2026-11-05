import { Directive, DoCheck, inject, input } from '@angular/core';
import { MatInput } from '@angular/material/input';

/** Bridges wrapper validation to Material's subscript without changing the form value. */
@Directive({ selector: 'input[matInput][appFieldErrorState]', standalone: true })
export class FieldErrorStateDirective implements DoCheck {
  readonly appFieldErrorState = input(false);
  private readonly field = inject(MatInput);

  ngDoCheck(): void {
    const invalid = this.appFieldErrorState();
    if (this.field.errorState !== invalid) {
      this.field.errorState = invalid;
      this.field.stateChanges.next();
    }
  }
}
