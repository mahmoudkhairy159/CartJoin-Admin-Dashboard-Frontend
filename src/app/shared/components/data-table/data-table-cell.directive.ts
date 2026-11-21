import { Directive, TemplateRef, inject, input } from '@angular/core';
import { EntityReference } from '@shared/utils/entity-destinations';

export interface DataTableCellContext<T extends object = object> {
  $implicit: T;
  row: T;
  reference?: EntityReference | null;
}

@Directive({
  selector: 'ng-template[appDataTableCell]',
  standalone: true,
})
export class DataTableCellDirective {
  readonly columnKey = input.required<string>({ alias: 'appDataTableCell' });
  /** A cell with its own controls renders the entity link alongside them. */
  readonly managesReference = input(false);
  readonly template = inject<TemplateRef<DataTableCellContext>>(TemplateRef);
}
