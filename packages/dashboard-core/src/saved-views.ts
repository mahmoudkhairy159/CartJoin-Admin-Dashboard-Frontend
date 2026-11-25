import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { ListFilterValues, ListQuerySort } from './index.js';

export interface SavedListView {
  name: string;
  filters: ListFilterValues;
  sort: ListQuerySort | null;
}

export interface SavedViewLabels {
  views: string;
  name: string;
  save: string;
  remove: string;
  unavailable: string;
}

function validView(value: unknown): value is SavedListView {
  if (!value || typeof value !== 'object') return false;
  const view = value as Partial<SavedListView>;
  return (
    typeof view.name === 'string' &&
    !!view.name.trim() &&
    !!view.filters &&
    typeof view.filters === 'object' &&
    !Array.isArray(view.filters) &&
    Object.values(view.filters).every((v) => typeof v === 'string' || typeof v === 'number') &&
    (view.sort === null ||
      (!!view.sort &&
        typeof view.sort.field === 'string' &&
        (view.sort.direction === 'asc' || view.sort.direction === 'desc')))
  );
}

function parseStoredValue(value: string | null): unknown {
  try {
    return value === null ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}

function legacyViews(key: string): SavedListView[] {
  const stored = parseStoredValue(localStorage.getItem(key));
  return Array.isArray(stored) ? stored.filter(validView) : [];
}

@Component({
  selector: 'cj-saved-views',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:storage)': 'refreshViews($event)',
    '(window:resize)': 'fitMenu()',
  },
  template: `
    @if (scope()) {
      <details tabindex="-1" (toggle)="onToggle($event)" (keydown.escape)="dismiss($event)">
        <summary>
          <i class="ri-file-list-3-line" aria-hidden="true"></i>
          <span>{{ labels().views }}</span>
          <i class="ri-arrow-down-s-line caret" aria-hidden="true"></i>
        </summary>
        <div
          #menu
          class="menu"
          [class.above]="opensAbove()"
          [style.translate.px]="menuShift()"
          [style.max-block-size.px]="menuRoom()"
        >
          @if (views().length) {
            <ul class="views">
              @for (view of views(); track view.name) {
                <li class="view">
                  <button type="button" class="choose" (click)="openView(view, $event)">
                    <bdi>{{ view.name }}</bdi>
                  </button>
                  <button
                    type="button"
                    class="remove"
                    [attr.aria-label]="labels().remove + ' ' + view.name"
                    (click)="remove(view.name)"
                  >
                    <i class="ri-delete-bin-line" aria-hidden="true"></i>
                  </button>
                </li>
              }
            </ul>
          }
          <form class="save-view" (submit)="save($event)">
            <label>
              <span>{{ labels().name }}</span>
              <input
                #name
                type="text"
                dir="auto"
                maxlength="60"
                autocomplete="off"
                [value]="draft()"
                (input)="draft.set(name.value)"
                (keydown.enter)="save($event)"
              />
            </label>
            <button type="submit" class="save" [disabled]="!draft().trim()">
              {{ labels().save }}
            </button>
            @if (failed()) {
              <p role="alert">{{ labels().unavailable }}</p>
            }
          </form>
        </div>
      </details>
    }
  `,
  styles: `
    :host {
      display: inline-block;
      font-size: var(--appTextSmall, 0.875rem);
      line-height: 1.55;
    }

    details {
      position: relative;
    }

    summary,
    button {
      font: inherit;
      cursor: pointer;
    }

    summary {
      display: flex;
      align-items: center;
      gap: var(--appSpace2, 0.5rem);
      min-block-size: var(--appTouchTarget, 2.75rem);
      box-sizing: border-box;
      padding-inline: var(--appSpace3, 0.75rem);
      border: 1px solid var(--appControlBorderColor, GrayText);
      border-radius: var(--appRadiusControl, 0.5rem);
      background: var(--appControlSurfaceColor, Canvas);
      color: var(--appHeadingColor, CanvasText);
      font-weight: 500;
      list-style: none;
      white-space: nowrap;
    }

    summary::-webkit-details-marker {
      display: none;
    }

    summary:hover,
    details[open] > summary {
      background: var(--appHoverSurfaceColor, ButtonFace);
      border-color: var(--appAccentFillColor, Highlight);
    }

    i {
      flex: none;
      color: var(--appMutedTextColor, GrayText);
      font-size: 1rem;
      line-height: 1;
    }

    .caret {
      transition: transform 160ms var(--app-motion-ease, ease-out);
    }

    details[open] .caret {
      transform: rotate(180deg);
    }

    .menu {
      position: absolute;
      inset-block-start: calc(100% + 0.5rem);
      inset-inline-end: 0;
      z-index: 5;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      inline-size: min(18rem, calc(100vw - 1rem));
      overflow: auto;
      background: var(--appElevatedSurfaceColor, Canvas);
      color: var(--appTextColor, CanvasText);
      border: 1px solid var(--appHairlineColor, GrayText);
      border-radius: var(--appRadiusCard, 0.75rem);
      box-shadow: var(--appOverlayShadow, 0 8px 24px rgb(0 0 0 / 10%));
    }

    :host-context([dir='rtl']) .menu {
      inset-inline-end: auto;
      inset-inline-start: 0;
    }

    .menu.above {
      inset-block-start: auto;
      inset-block-end: calc(100% + 0.5rem);
    }

    .views {
      min-block-size: var(--appTouchTarget, 2.75rem);
      max-block-size: 12rem;
      overflow: auto;
      overscroll-behavior: contain;
      margin: 0;
      padding: var(--appSpace2, 0.5rem);
      list-style: none;
    }

    .view {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: stretch;
      border-radius: var(--appRadiusControl, 0.5rem);
    }

    .view + .view {
      margin-block-start: var(--appSpace1, 0.25rem);
    }

    .view:hover,
    .view:focus-within {
      background: var(--appHoverSurfaceColor, ButtonFace);
    }

    .choose,
    .remove {
      min-block-size: var(--appTouchTarget, 2.75rem);
      padding-block: 0;
      border: 0;
      border-radius: var(--appRadiusControl, 0.5rem);
      background: transparent;
      color: inherit;
    }

    .choose {
      padding-inline: var(--appSpace2, 0.5rem);
      overflow-wrap: anywhere;
      text-align: start;
    }

    .remove {
      display: grid;
      place-items: center;
      inline-size: var(--appTouchTarget, 2.75rem);
      padding-inline: 0;
    }

    .remove:hover,
    .remove:focus-visible {
      background: var(--appNegativeSoftColor, ButtonFace);
    }

    .remove:hover i,
    .remove:focus-visible i {
      color: var(--appNegativeColor, CanvasText);
    }

    .save-view {
      display: grid;
      flex: none;
      gap: var(--appSpace3, 0.75rem);
      margin: 0;
      padding: var(--appSpace3, 0.75rem);
    }

    .views + .save-view {
      border-block-start: 1px solid var(--appHairlineColor, GrayText);
    }

    label {
      display: grid;
      gap: var(--appSpace1, 0.25rem);
      color: var(--appHeadingColor, CanvasText);
      font-weight: 500;
    }

    input {
      box-sizing: border-box;
      inline-size: 100%;
      min-block-size: var(--appTouchTarget, 2.75rem);
      padding-inline: var(--appSpace3, 0.75rem);
      border: 1px solid var(--appControlBorderColor, GrayText);
      border-radius: var(--appRadiusControl, 0.5rem);
      background: var(--appControlSurfaceColor, Canvas);
      color: var(--appHeadingColor, CanvasText);
      font: inherit;
      font-weight: 400;
    }

    .save {
      min-block-size: var(--appTouchTarget, 2.75rem);
      padding-inline: var(--appSpace3, 0.75rem);
      border: 1px solid transparent;
      border-radius: var(--appRadiusControl, 0.5rem);
      background: var(--appAccentFillColor, Highlight);
      color: var(--cj-on-accent, HighlightText);
      font-weight: 500;
    }

    .save:enabled:hover {
      background: var(--cj-accent-hover, Highlight);
    }

    .save:disabled {
      border-color: var(--appHairlineColor, GrayText);
      background: var(--appHoverSurfaceColor, ButtonFace);
      color: var(--appMutedTextColor, GrayText);
      cursor: default;
    }

    :is(summary, button, input):focus-visible {
      outline: var(--appFocusRingWidth, 2px) solid var(--appFocusRingColor, Highlight);
      outline-offset: -2px;
    }

    [role='alert'] {
      margin: 0;
      color: var(--appNegativeColor, CanvasText);
    }

    @media (prefers-reduced-motion: reduce) {
      .caret {
        transition: none;
      }
    }
  `,
})
export class SavedViewsComponent {
  readonly scope = input.required<string | null>();
  readonly filters = input.required<ListFilterValues>();
  readonly captureFilters = input<(() => ListFilterValues) | null>(null);
  readonly sort = input.required<ListQuerySort | null>();
  readonly labels = input.required<SavedViewLabels>();
  readonly restore = output<SavedListView>();
  readonly draft = signal('');
  readonly failed = signal(false);
  readonly menuShift = signal(0);
  readonly opensAbove = signal(false);
  readonly menuRoom = signal<number | null>(null);
  private readonly menu = viewChild<ElementRef<HTMLDivElement>>('menu');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('name');
  private readonly revision = signal(0);
  private readonly key = computed(() => (this.scope() ? 'cartjoin.views.' + this.scope() : null));
  private readonly entryPrefix = computed(() => {
    const key = this.key();
    return key === null ? null : key + '/';
  });

  readonly views = computed(() => {
    this.revision();
    const key = this.key();
    const prefix = this.entryPrefix();
    if (!key || !prefix) return [];

    try {
      const views = new Map(legacyViews(key).map((view) => [view.name, view]));
      for (let index = 0; index < localStorage.length; index++) {
        const entry = localStorage.key(index);
        if (!entry?.startsWith(prefix)) continue;

        const name = entry.slice(prefix.length);
        const stored = parseStoredValue(localStorage.getItem(entry));
        if (stored === null) {
          views.delete(name);
        } else if (validView(stored) && stored.name === name) {
          views.set(name, stored);
        }
      }
      return [...views.values()];
    } catch {
      return [];
    }
  });

  onToggle(event: Event): void {
    if ((event.target as HTMLDetailsElement).open) {
      this.fitMenu();
    } else {
      this.resetDraft();
    }
    this.failed.set(false);
  }

  refreshViews(event: StorageEvent): void {
    const prefix = this.entryPrefix();
    if (
      prefix &&
      (event.key === null || event.key === this.key() || event.key.startsWith(prefix))
    ) {
      this.revision.update((revision) => revision + 1);
    }
  }

  fitMenu(): void {
    const menu = this.menu()?.nativeElement;
    const details = menu?.closest('details');
    if (!menu || !details?.open) return;

    const bounds = details.getBoundingClientRect();
    const width = menu.getBoundingClientRect().width;
    const viewport = menu.ownerDocument.documentElement;
    // The menu follows the trigger's physical right edge in both directions.
    // In RTL that edge is the logical start; viewport clamping still keeps it visible.
    const left = bounds.right - width;
    const margin = 8;
    const fittedLeft = Math.max(margin, Math.min(left, viewport.clientWidth - width - margin));
    this.menuShift.set(fittedLeft - left);

    const below = viewport.clientHeight - bounds.bottom - 2 * margin;
    const above = bounds.top - 2 * margin;
    const opensAbove = below < 240 && above > below;
    this.opensAbove.set(opensAbove);
    this.menuRoom.set(Math.max(0, opensAbove ? above : below));
  }

  openView(view: SavedListView, event: Event): void {
    this.restore.emit(view);
    const details = (event.currentTarget as HTMLElement).closest('details');
    if (details) this.close(details);
  }

  dismiss(event: Event): void {
    const details = event.currentTarget as HTMLDetailsElement;
    if (!details.open) return;
    event.stopPropagation();
    this.close(details);
  }

  private close(details: HTMLDetailsElement): void {
    details.open = false;
    this.resetDraft();
    this.failed.set(false);
    details.querySelector('summary')?.focus();
  }

  private resetDraft(): void {
    this.draft.set('');
    this.nameInput()?.nativeElement.form?.reset();
  }

  save(event: Event): void {
    if (event instanceof KeyboardEvent && event.isComposing) return;
    event.preventDefault();
    const name = this.draft().trim().slice(0, 60);
    if (!name) return;
    const filters = this.captureFilters()?.() ?? this.filters();
    if (this.write(name, { name, filters, sort: this.sort() })) {
      this.resetDraft();
    }
  }

  remove(name: string): void {
    this.write(name, null);
  }

  private write(name: string, view: SavedListView | null): boolean {
    const key = this.key();
    const prefix = this.entryPrefix();
    if (!key || !prefix) return false;

    try {
      // Independent keys let two tabs save different names without overwriting each other.
      // A null entry hides a view that was saved in the older array format.
      const entry = prefix + name;
      if (view || legacyViews(key).some((legacy) => legacy.name === name)) {
        localStorage.setItem(entry, JSON.stringify(view));
      } else {
        localStorage.removeItem(entry);
      }
      this.revision.update((v) => v + 1);
      this.failed.set(false);
      return true;
    } catch {
      this.failed.set(true);
      return false;
    }
  }
}
