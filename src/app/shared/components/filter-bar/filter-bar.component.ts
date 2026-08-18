import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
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

@Component({
  selector: 'app-filter-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, TranslatePipe],
  template: `
    <div class="filter-bar">
      <mat-form-field appearance="outline" class="filter-bar__search">
        <mat-label>{{ searchLabel() }}</mat-label>
        <input
          matInput
          type="search"
          [value]="query()['search'] ?? ''"
          (input)="onSearch(inputValue($event))"
        />
      </mat-form-field>

      @for (filter of filters(); track filter.key) {
        <mat-form-field appearance="outline">
          <mat-label>{{ filter.label }}</mat-label>
          <mat-select
            [value]="query()[filter.key] ?? ''"
            (selectionChange)="onFilterChange(filter.key, $event.value)"
          >
            <mat-option value="">{{ filter.allLabel ?? ('filters.all' | translate) }}</mat-option>
            @for (option of filter.options; track option.value) {
              <mat-option [value]="option.value">{{ option.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }

      <button mat-stroked-button type="button" (click)="clearAll()">{{ clearLabel() }}</button>
    </div>
  `,
  styles: `
    .filter-bar {
      display: flex;
      align-items: center;
      gap: var(--app-space-3);
      flex-wrap: wrap;
    }

    .filter-bar__search {
      flex: 1 1 260px;
    }

    mat-form-field {
      flex: 0 1 220px;
    }

    button {
      min-height: 40px;
    }
  `,
})
export class FilterBarComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  readonly searchLabel = input('filters.search');
  readonly clearLabel = input('filters.clearAll');
  readonly filters = input<readonly FilterDefinition[]>([]);
  readonly initialQuery = input<FilterBarQuery>({});
  readonly queryChange = output<FilterBarQuery>();

  readonly query = signal<FilterBarQuery>({});

  constructor() {
    this.destroyRef.onDestroy(() => this.clearTimer());
  }

  ngOnInit(): void {
    this.query.set(cleanQuery(this.initialQuery()));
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
    this.query.set({});
    this.queryChange.emit({});
  }

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  private patchQuery(key: string, value: FilterValue | undefined): void {
    const next = cleanQuery({ ...this.query(), [key]: value });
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
