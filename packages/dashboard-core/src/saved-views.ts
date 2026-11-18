import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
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

@Component({
  selector: 'cj-saved-views',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (scope()) {
      <details (toggle)="resetInput($event)">
        <summary>{{ labels().views }}</summary>
        <div class="menu">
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
      min-width: 15rem;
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
      display: block;
      margin-block: 0.25rem 0.5rem;
      width: 100%;
    }
  `,
})
export class SavedViewsComponent {
  readonly scope = input.required<string | null>();
  readonly filters = input.required<ListFilterValues>();
  readonly sort = input.required<ListQuerySort | null>();
  readonly labels = input.required<SavedViewLabels>();
  readonly restore = output<SavedListView>();
  readonly draft = signal('');
  readonly failed = signal(false);
  private readonly revision = signal(0);
  private readonly key = computed(() => (this.scope() ? 'cartjoin.views.' + this.scope() : null));
  readonly views = computed(() => {
    this.revision();
    const key = this.key();
    if (!key) return [];
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(stored) ? stored.filter(validView) : [];
    } catch {
      return [];
    }
  });

  resetInput(event: Event): void {
    if (!(event.target as HTMLDetailsElement).open) this.draft.set('');
    this.failed.set(false);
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
    const next = this.views().filter((view) => view.name !== name);
    if (this.write([...next, { name, filters: this.filters(), sort: this.sort() }]))
      this.draft.set('');
  }

  remove(name: string): void {
    this.write(this.views().filter((view) => view.name !== name));
  }

  private write(views: SavedListView[]): boolean {
    const key = this.key();
    if (!key) return false;
    try {
      localStorage.setItem(key, JSON.stringify(views));
      this.revision.update((v) => v + 1);
      this.failed.set(false);
      return true;
    } catch {
      this.failed.set(true);
      return false;
    }
  }
}
