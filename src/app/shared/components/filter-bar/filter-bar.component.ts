import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  computed,
  contentChild,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatMenu, MatMenuModule } from '@angular/material/menu';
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
 * Marks a consumer-supplied `<mat-menu filterBarViewOptions>` projected into
 * `app-filter-bar` as the target of the toolbar's "View options" pill. The
 * filter bar renders the pill and wires it to this menu; the consumer owns
 * the menu's content. Without a projected menu the pill is not rendered.
 */
@Directive({
  selector: '[filterBarViewOptions]',
  standalone: true,
})
export class FilterBarViewOptionsDirective {
  readonly menu = inject(MatMenu);
}

/**
 * List toolbar: pill-shaped triggers on the left (surface background, 1px
 * border, small icon + label) and a bordered search box on the right. All
 * controls share one recipe — white surface, 1px `#b1b5c3` border, 8px
 * radius, 41px height — so the toolbar reads as a single family.
 *
 * Left pills:
 * - **Filters** (rendered only while `filters` is non-empty) opens a MatMenu
 *   popover with one compact select per `FilterDefinition` and a footer
 *   "Clear all filters" action that stays visible but disabled while no query
 *   value is set. The pill carries a chevron that flips while the popover is
 *   open plus a count badge while any popover filter is active, because the
 *   selects are hidden behind the popover. MatMenu is used over a hand-rolled
 *   CDK overlay for its free click-outside/Escape dismissal, focus handling,
 *   and RTL-aware positioning.
 * - **View Options** exists only as a projection slot: project
 *   `<mat-menu filterBarViewOptions>…</mat-menu>` into this component and the
 *   pill appears, triggering that menu. The component invents no view-option
 *   behavior of its own; with nothing projected the pill is absent.
 *
 * The search box uses component-owned class names (`filter-bar__search*`)
 * rather than the Tagus card-header `.search-box` globals, so its bordered
 * look — magnifier inside at the inline start — cannot be restyled by
 * whatever card the toolbar happens to sit in.
 *
 * Behavior contract: 300 ms debounced search, `queryChange` emits with
 * `cleanQuery` semantics (empty string and undefined dropped), and
 * `initialQuery` sync guarded by `lastIncoming`.
 */
@Component({
  selector: 'app-filter-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatFormFieldModule, MatMenuModule, MatSelectModule, TranslatePipe],
  template: `
    <div class="filter-bar d-flex align-items-center flex-wrap">
      <div class="filter-bar__group d-flex align-items-center">
        @if (filters().length > 0) {
          <button
            type="button"
            class="filter-bar__pill filter-bar__pill--filters"
            [class.is-open]="filtersOpen()"
            [matMenuTriggerFor]="filtersMenu"
            (menuOpened)="filtersOpen.set(true)"
            (menuClosed)="filtersOpen.set(false)"
          >
            <i class="ri-filter-3-line" aria-hidden="true"></i>
            <span>{{ 'filters.title' | translate }}</span>
            @if (activeFilterCount() > 0) {
              <span class="filter-bar__count">{{ activeFilterCount() }}</span>
            }
            <i class="ri-arrow-down-s-line filter-bar__chevron" aria-hidden="true"></i>
          </button>
        }

        @if (viewOptionsSlot(); as viewOptions) {
          <button
            type="button"
            class="filter-bar__pill filter-bar__pill--view-options"
            [matMenuTriggerFor]="viewOptions.menu"
          >
            <i class="ri-apps-line" aria-hidden="true"></i>
            <span>{{ 'filters.viewOptions' | translate }}</span>
          </button>
        }
      </div>

      <!-- Projected mat-menu (display: none) triggered by the View options pill. -->
      <ng-content select="[filterBarViewOptions]" />

      <form class="filter-bar__search" role="search" (submit)="$event.preventDefault()">
        <input
          class="filter-bar__search-input d-block"
          type="search"
          [attr.aria-label]="searchLabel()"
          [placeholder]="searchLabel()"
          [value]="query()['search'] ?? ''"
          (input)="onSearch(inputValue($event))"
        />
        <button type="submit" class="filter-bar__search-icon" [attr.aria-label]="searchLabel()">
          <i class="ri-search-line" aria-hidden="true"></i>
        </button>
      </form>
    </div>

    <mat-menu #filtersMenu="matMenu" class="filter-bar-menu" [overlapTrigger]="false">
      <div class="filter-bar__panel">
        <div class="filter-bar__body">
          @for (filter of filters(); track filter.key) {
            <div class="filter-bar__row">
              <span class="filter-bar__label">{{ filter.label }}</span>
              <div class="tagus-form-group without-icon filter-bar__control">
                <mat-form-field appearance="fill" subscriptSizing="dynamic">
                  <mat-select
                    [value]="query()[filter.key] ?? null"
                    [aria-label]="filter.label"
                    [placeholder]="'filters.selectPlaceholder' | translate"
                    (selectionChange)="onFilterChange(filter.key, $event.value)"
                  >
                    <mat-option value="">{{ filter.allLabel ?? ('filters.all' | translate) }}</mat-option>
                    @for (option of filter.options; track option.value) {
                      <mat-option [value]="option.value">{{ option.label }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </div>
            </div>
          }
        </div>
        <div class="filter-bar__footer">
          <button
            type="button"
            class="filter-bar__clear"
            [disabled]="!hasActiveFilters()"
            (click)="clearAll()"
          >
            <i class="ri-delete-bin-line" aria-hidden="true"></i>
            <span>{{ clearLabel() }}</span>
          </button>
        </div>
      </div>
    </mat-menu>
  `,
  styles: `
    :host {
      display: block;
    }

    .filter-bar {
      column-gap: 10px;
    }

    .filter-bar__group {
      column-gap: 8px;
    }

    /* Bordered surface controls: pills and the search box share one recipe
       (white surface, 1px border, 8px radius, 41px height) so the toolbar
       reads as a single family. */
    .filter-bar__pill {
      display: inline-flex;
      align-items: center;
      column-gap: 6px;
      height: 41px;
      padding-inline: 14px;
      background-color: var(--whiteColor);
      border: 1px solid #b1b5c3;
      border-radius: 8px;
      color: var(--paragraphColor);
      font-size: 14px;
      font-weight: 500;
      line-height: 1;
      cursor: pointer;
      transition: var(--transition);
    }

    .filter-bar__pill i {
      font-size: 16px;
      line-height: 1;
    }

    .filter-bar__pill:hover {
      color: var(--heraBlueColor);
      border-color: var(--heraBlueColor);
    }

    .filter-bar__count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding-inline: 5px;
      border-radius: 9px;
      background-color: var(--heraBlueColor);
      color: var(--whiteColor);
      font-size: 11px;
      font-weight: 600;
    }

    .filter-bar__chevron {
      font-size: 18px;
      margin-inline-end: -4px;
      transition: var(--transition);
    }

    .filter-bar__pill.is-open .filter-bar__chevron {
      transform: rotate(180deg);
    }

    .filter-bar__search {
      position: relative;
      width: 240px;
      max-width: 100%;
      margin-inline-start: auto;
    }

    .filter-bar__search-input {
      width: 100%;
      height: 41px;
      padding-inline: 38px 14px;
      background-color: var(--whiteColor);
      border: 1px solid #b1b5c3;
      border-radius: 8px;
      color: var(--blackColor);
      font-size: 14px;
      outline: 0;
      transition: var(--transition);
    }

    .filter-bar__search-input::placeholder {
      color: #a9a9c8;
      transition: var(--transition);
    }

    .filter-bar__search-input:focus {
      border-color: var(--heraBlueColor);
    }

    .filter-bar__search-icon {
      position: absolute;
      top: 50%;
      inset-inline-start: 13px;
      transform: translateY(-50%);
      display: inline-flex;
      padding: 0;
      border: 0;
      background-color: transparent;
      color: #a9a9c8;
      font-size: 17px;
      line-height: 1;
      cursor: pointer;
      transition: var(--transition);
    }

    .filter-bar__search-icon:hover {
      color: var(--blackColor);
    }

    /* Popover content; renders inside the MatMenu overlay panel. */
    .filter-bar__panel {
      display: flex;
      flex-direction: column;
      width: 320px;
      max-width: calc(100vw - 48px);
      /* Undo the ".mat-mdc-menu-content" vertical padding so the body and
         footer control the panel's vertical rhythm entirely. */
      margin-block: -8px;
    }

    .filter-bar__body {
      display: grid;
      row-gap: 14px;
      max-height: 320px;
      overflow-y: auto;
      padding: 18px;
    }

    .filter-bar__row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      column-gap: 12px;
    }

    .filter-bar__label {
      color: var(--paragraphColor);
      font-weight: 400;
    }

    .filter-bar__control {
      flex: 0 0 200px;
      width: 200px;
      margin-bottom: 0;
    }

    .filter-bar__control mat-form-field {
      width: 100%;
    }

    .filter-bar__footer {
      padding: 2px 18px 18px;
    }

    .filter-bar__clear {
      display: flex;
      align-items: center;
      justify-content: center;
      column-gap: 8px;
      width: 100%;
      padding: 10px;
      background-color: var(--whiteColor);
      border: 1px solid #b1b5c3;
      border-radius: 8px;
      color: var(--paragraphColor);
      font-size: 14px;
      cursor: pointer;
      transition: var(--transition);
    }

    .filter-bar__clear:not(:disabled):hover {
      border-color: var(--heraBlueColor);
      color: var(--heraBlueColor);
    }

    .filter-bar__clear:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Dark theme: same recipe as the language-switcher pills and the dark
       menu/select overrides in _ui-kit.scss. */
    :host-context(body.dark-theme) .filter-bar__pill {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.1);
      color: #828690;
    }

    :host-context(body.dark-theme) .filter-bar__pill:hover {
      color: var(--heraBlueColor);
      border-color: var(--heraBlueColor);
    }

    :host-context(body.dark-theme) .filter-bar__search-input {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.1);
      color: var(--whiteColor);
    }

    :host-context(body.dark-theme) .filter-bar__search-input::placeholder,
    :host-context(body.dark-theme) .filter-bar__search-icon {
      color: #828690;
    }

    :host-context(body.dark-theme) .filter-bar__search-input:focus {
      border-color: var(--heraBlueColor);
    }

    :host-context(body.dark-theme) .filter-bar__search-icon:hover {
      color: var(--whiteColor);
    }

    :host-context(body.dark-theme) .filter-bar__label {
      color: #828690;
    }

    :host-context(body.dark-theme) .filter-bar__clear {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.15);
      color: #828690;
    }

    :host-context(body.dark-theme) .filter-bar__clear:not(:disabled):hover {
      border-color: var(--heraBlueColor);
      color: var(--heraBlueColor);
      background-color: #1e2227;
    }

    /* The overlay wrappers (.mat-mdc-menu-panel, the mat-form-field internals)
       come from MatMenu's own templates inside the CDK overlay, so encapsulated
       selectors cannot reach them. Pierce once, scoped to the class passed via
       the mat-menu "filter-bar-menu" class; radius follows the toolbar family
       (8px), border matches Tagus card borders (light) and the dark-theme
       border overrides (dark). Surface color, elevation, and dismissal come
       from the themed MatMenu itself. */
    ::ng-deep .filter-bar-menu.mat-mdc-menu-panel {
      border: 1px solid #eef0f7;
      border-radius: 8px;
    }

    ::ng-deep .filter-bar-menu .tagus-form-group .mat-mdc-text-field-wrapper {
      border-radius: 8px;
      background-color: var(--whiteColor);
    }

    ::ng-deep body.dark-theme .filter-bar-menu.mat-mdc-menu-panel {
      border-color: rgba(255, 255, 255, 0.15);
    }

    ::ng-deep body.dark-theme .filter-bar-menu .tagus-form-group .mat-mdc-text-field-wrapper {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.15);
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

  /** Whether the filters popover is open; flips the pill's chevron. */
  readonly filtersOpen = signal(false);

  /** The consumer's projected View options menu, if any. */
  readonly viewOptionsSlot = contentChild(FilterBarViewOptionsDirective);

  /** How many popover filters hold a value; the search box is excluded because it stays visible. */
  readonly activeFilterCount = computed(
    () =>
      this.filters().filter((filter) => {
        const value = this.query()[filter.key];
        return value !== undefined && value !== '';
      }).length,
  );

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

  onSearch(value: string): void {
    this.clearTimer();
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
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
