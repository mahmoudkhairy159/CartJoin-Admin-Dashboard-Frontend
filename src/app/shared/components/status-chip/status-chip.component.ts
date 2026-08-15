import { Component, input } from '@angular/core';

@Component({
  selector: 'app-status-chip',
  standalone: true,
  template: `<span class="app-chip">{{ label() }}</span>`,
})
export class StatusChipComponent {
  readonly value = input.required<string | number>();
  readonly labelMap = input<Readonly<Record<string | number, string>>>({});

  label(): string {
    return this.labelMap()[this.value()] ?? String(this.value());
  }
}
