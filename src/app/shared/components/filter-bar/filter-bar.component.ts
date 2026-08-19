import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

export type FilterValue = string | number;

export interface FilterOption {
  label: string;
  value: FilterValue;
}

export interface FilterDefinition {
  key: string;
  label: string;
  options: readonly FilterOption[];
  /** Optional wording for the empty ("match everything") option; defaults to the translated `filters.all`. */
  allLabel?: string;
}

export type FilterBarQuery = Record<string, FilterValue | undefined>;

/**
 * List toolbar composed from Tagus primitives: the card-header `.search-box`
 * (`styles.scss` `.tagus-card .mat-mdc-card-header .search-box`) and basic-form
 * `.tagus-form-group.without-icon` selects. Place this inside a `mat-card-header`
 * action row (Tagus products / products-orders) so the search pill inherits
 * those styles; selects stay compact without a second design language.
 */
@Component({
  selector: 'app-filter-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatFormFieldModule, MatSelectModule, TranslatePipe],
  template: `
    <div class="filter-bar d-flex align-items-center flex-wrap">
      <form class="search-box position-relative" role="search" (submit)="$event.preventDefault()">
        <input
          class="input-search d-block"
          type="search"
          [attr.aria-label]="searchLabel()"
          [placeholder]="searchLabel()"
          [value]="query()['search'] ?? ''"
          (input)="onSearch(inputValue($event))"
        />
        <button type="submit" [attr.aria-label]="searchLabel()">
          <i class="ri-search-line" aria-hidden="true"></i>
        </button>
      </form>

      @for (filter of filters(); track filter.key) {
        <div class="tagus-form-group without-icon filter-bar__filter">
          <mat-form-field appearance="fill" subscriptSizing="dynamic">
            <mat-select
              [value]="query()[filter.key] ?? ''"
              [attr.aria-label]="filter.label"
              (selectionChange)="onFilterChange(filter.key, $event.value)"
            >
              <mat-select-trigger>
                {{ selectedLabel(filter) }}
              </mat-select-trigger>
              <mat-option value="">{{ filter.allLabel ?? ('filters.all' | translate) }}</mat-option>
              @for (option of filter.options; track option.value) {
                <mat-option [value]="option.value">{{ option.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      }

      @if (hasActiveFilters()) {
        <button mat-flat-button class="gray" type="button" (click)="clearAll()">
          {{ clearLabel() }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .filter-bar {
      gap: 10px;
    }

    .filter-bar__filter {
      flex: 0 1 180px;
      min-width: 140px;
      margin-bottom: 0;
    }

    .filter-bar__filter mat-form-field {
      width: 100%;
    }
  `,
})
export class FilterBarComponent {
  private readonly destroyRef = inject(DestroyRef);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private lastIncoming: FilterBarQuery = {};

  readonly searchLabel = input('filters.search');
  readonly clearLabel = input('filters.clearAll');
  readonly filters = input<readonly FilterDefinition[]>([]);
  readonly initialQuery = input<FilterBarQuery>({});
  readonly queryChange = output<FilterBarQuery>();

  readonly query = signal<FilterBarQuery>({});

  constructor() {
    this.destroyRef.onDestroy(() => this.clearTimer());

    effect(() => {
      const incoming = cleanQuery(this.initialQuery());
      untracked(() => {
        if (sameQuery(incoming, this.lastIncoming)) {
          return;
        }

        this.lastIncoming = incoming;
        this.query.set(incoming);
      });
    });
  }

  hasActiveFilters(): boolean {
    return Object.keys(this.query()).length > 0;
  }

  selectedLabel(filter: FilterDefinition): string {
    const value = this.query()[filter.key];
    if (value === undefined || value === '') {
      return filter.label;
    }

    return filter.options.find((option) => option.value === value)?.label ?? filter.label;
  }

  onSearch(value: string): void {
    this.clearTimer();
    this.searchTimer = setTimeout(() => {
      this.patchQuery('search', value.trim() || undefined);
    }, 300);
  }

  onFilterChange(key: string, value: FilterValue | ''): void {
    this.patchQuery(key, value === '' ? undefined : value);
  }

  clearAll(): void {
    this.clearTimer();
    this.lastIncoming = {};
    this.query.set({});
    this.queryChange.emit({});
  }

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  private patchQuery(key: string, value: FilterValue | undefined): void {
    const next = cleanQuery({ ...this.query(), [key]: value });
    this.lastIncoming = next;
    this.query.set(next);
    this.queryChange.emit(next);
  }

  private clearTimer(): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  }
}

function cleanQuery(query: FilterBarQuery): FilterBarQuery {
  const next: FilterBarQuery = {};
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      next[key] = value;
    }
  });
  return next;
}

function sameQuery(left: FilterBarQuery, right: FilterBarQuery): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  return leftKeys.every((key) => left[key] === right[key]);
}
