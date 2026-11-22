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
      <details (toggle)="onToggle($event)">
        <summary>{{ labels().views }}</summary>
        <div #menu class="menu" [style.translate.px]="menuShift()">
          @for (view of views(); track view.name) {
            <div class="view">
              <button type="button" class="choose" (click)="openView(view, $event)">
                {{ view.name }}
              </button>
              <button
                type="button"
                [attr.aria-label]="labels().remove + ' ' + view.name"
                (click)="remove(view.name)"
              >
                ×
              </button>
            </div>
          }
          <label
            >{{ labels().name }}
            <input
              #name
              type="text"
              maxlength="60"
              [value]="draft()"
              (input)="draft.set(name.value)"
              (keydown.enter)="save($event)"
          /></label>
          <button type="button" [disabled]="!draft().trim()" (click)="save($event)">
            {{ labels().save }}
          </button>
          @if (failed()) {
            <p role="alert">{{ labels().unavailable }}</p>
          }
        </div>
      </details>
    }
  `,
  styles: `
    :host {
      display: inline-block;
    }
    details {
      position: relative;
    }
    summary,
    button {
      cursor: pointer;
    }
    summary {
      padding: 0.5rem 0.75rem;
      white-space: nowrap;
    }
    .menu {
      position: absolute;
      inset-inline-end: 0;
      z-index: 5;
      box-sizing: border-box;
      inline-size: min(15rem, calc(100vw - 1rem));
      padding: 0.75rem;
      background: var(--appSurface, Canvas);
      color: var(--appText, CanvasText);
      border: 1px solid var(--appBorder, GrayText);
      border-radius: 6px;
    }
    .view {
      display: flex;
      justify-content: space-between;
      margin-bottom: 0.25rem;
    }
    button,
    input {
      font: inherit;
    }
    button {
      color: inherit;
      background: transparent;
      border: 1px solid var(--appBorder, GrayText);
      border-radius: 4px;
      padding: 0.25rem 0.5rem;
    }
    .choose {
      border: none;
      overflow-wrap: anywhere;
      text-align: start;
    }
    input {
      box-sizing: border-box;
      display: block;
      margin-block: 0.25rem 0.5rem;
      width: 100%;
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
  private readonly menu = viewChild<ElementRef<HTMLDivElement>>('menu');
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
      this.draft.set('');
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
    const viewportWidth = menu.ownerDocument.documentElement.clientWidth;
    const rtl = menu.ownerDocument.defaultView?.getComputedStyle(menu).direction === 'rtl';
    const left = rtl ? bounds.left : bounds.right - width;
    const margin = 8;
    const fittedLeft = Math.max(margin, Math.min(left, viewportWidth - width - margin));
    this.menuShift.set(fittedLeft - left);
  }

  openView(view: SavedListView, event: Event): void {
    this.restore.emit(view);
    const details = (event.currentTarget as HTMLElement).closest('details');
    if (details) details.open = false;
  }

  save(event: Event): void {
    event.preventDefault();
    const name = this.draft().trim().slice(0, 60);
    if (!name) return;
    const filters = this.captureFilters()?.() ?? this.filters();
    if (this.write(name, { name, filters, sort: this.sort() })) {
      this.draft.set('');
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
