import {
  CdkDrag,
  CdkDragHandle,
  CdkDragPlaceholder,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { FaqListItem } from '@domain/models/faq.model';

/**
 * Pure drag-to-reorder list: items in, ordered ids out. Framing — title, save
 * and cancel actions, load and save state — belongs to the host, currently
 * `FaqReorderDialogComponent`, so this stays testable without a dialog around
 * it and the row design can stay compact enough for a modal.
 */
@Component({
  selector: 'app-faq-reorder-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDrag, CdkDragHandle, CdkDragPlaceholder, CdkDropList],
  template: `
    <ol
      cdkDropList
      class="faq-reorder"
      [attr.aria-label]="listLabel()"
      (cdkDropListDropped)="drop($event.previousIndex, $event.currentIndex)"
    >
      @for (item of itemsState(); track item.id; let index = $index) {
        <li class="faq-reorder__item" cdkDrag [cdkDragDisabled]="busy()">
          <div class="faq-reorder__placeholder" *cdkDragPlaceholder></div>

          <button
            type="button"
            class="faq-reorder__handle"
            cdkDragHandle
            [disabled]="busy()"
            [attr.aria-label]="handleLabel()"
          >
            <i class="ri-draggable" aria-hidden="true"></i>
          </button>

          <span class="faq-reorder__position">{{ index + 1 }}</span>

          <span class="faq-reorder__question"
            ><bdi dir="auto">{{ item.question }}</bdi></span
          >

          @if (item.faq_category?.name; as categoryName) {
            <span class="faq-reorder__category"
              ><bdi dir="auto">{{ categoryName }}</bdi></span
            >
          }
        </li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
    }

    .faq-reorder {
      display: grid;
      gap: 8px;
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .faq-reorder__item {
      display: flex;
      align-items: center;
      gap: 12px;
      /* Grid items default to min-width:auto, so the nowrap question would push
         the track wider than the dialog and produce a horizontal scrollbar. */
      min-width: 0;
      padding: 12px 14px;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--cj-radius-md);
      background-color: var(--whiteColor);
    }

    .faq-reorder__item.cdk-drag-preview {
      box-shadow: var(--appOverlayShadow);
    }

    .faq-reorder__placeholder {
      height: 46px;
      border: 1px dashed var(--heraBlueColor);
      border-radius: var(--cj-radius-md);
      background-color: var(--appNeutralSoftColor);
    }

    .faq-reorder__handle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      width: 30px;
      height: 30px;
      padding: 0;
      border: none;
      border-radius: var(--cj-radius-sm);
      background-color: var(--appNeutralSoftColor);
      color: var(--heraBlueColor);
      cursor: grab;
    }

    .faq-reorder__handle:active {
      cursor: grabbing;
    }

    .faq-reorder__handle:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }

    .faq-reorder__position {
      flex: 0 0 auto;
      min-width: 22px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-sm);
      font-weight: 500;
      text-align: center;
    }

    .faq-reorder__question {
      flex: 1 1 auto;
      min-width: 0;
      color: var(--blackColor);
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .faq-reorder__category {
      flex: 0 0 auto;
      padding: 2px 10px;
      border-radius: var(--cj-radius-sm);
      background-color: var(--appNeutralSoftColor);
      color: var(--heraBlueColor);
      font-size: var(--cj-text-xs);
      white-space: nowrap;
    }

    :host-context(body.dark-theme) .faq-reorder__item {
      border-color: var(--appBorderColor);
      background-color: var(--appElevatedSurfaceColor);
    }

    :host-context(body.dark-theme) .faq-reorder__question {
      color: var(--whiteColor);
    }
  `,
})
export class FaqReorderListComponent {
  readonly items = input.required<readonly FaqListItem[]>();
  readonly handleLabel = input.required<string>();
  readonly listLabel = input<string | null>(null);
  readonly busy = input(false);

  /** The full id order after every drop; the host decides when to persist it. */
  readonly orderChange = output<readonly number[]>();

  readonly itemsState = signal<readonly FaqListItem[]>([]);

  constructor() {
    // Signal inputs do not require ngOnChanges; sync the editable copy whenever
    // the host reloads the tenant's FAQ set.
    effect(() => {
      const next = this.items();
      untracked(() => this.itemsState.set([...next]));
    });
  }

  drop(previousIndex: number, currentIndex: number): void {
    if (previousIndex === currentIndex || this.busy()) {
      return;
    }

    const next = [...this.itemsState()];
    moveItemInArray(next, previousIndex, currentIndex);
    this.itemsState.set(next);
    this.orderChange.emit(next.map((item) => item.id));
  }
}
