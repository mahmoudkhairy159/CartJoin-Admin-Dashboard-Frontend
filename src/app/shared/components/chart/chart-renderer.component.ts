import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  input,
  viewChild,
} from '@angular/core';
import type { ApexOptions } from 'ng-apexcharts';

/** The dashboard is client-rendered. Load only the browser chart engine when this view is mounted. */
@Component({
  selector: 'app-chart-renderer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<div #plot></div>',
})
export class ChartRendererComponent {
  readonly options = input.required<ApexOptions>();
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const options = this.options();
      const element = this.plot().nativeElement;
      const container = element.ownerDocument.createElement('div');
      element.replaceChildren(container);
      let active = true;
      let chart: { destroy(): void } | undefined;
      onCleanup(() => {
        active = false;
        chart?.destroy();
        container.remove();
      });
      void import('apexcharts/client').then(async ({ default: ApexCharts }) => {
        if (!active) return;
        const instance = new ApexCharts(container, options);
        chart = instance;
        await instance.render();
      });
    });
  }
}
