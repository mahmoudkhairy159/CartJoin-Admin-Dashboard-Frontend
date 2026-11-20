import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenu, MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';

export type FilterValue = string | number;

export interface FilterOption {
  label: string;
  value: FilterValue;
}

interface FilterBarSortOption {
  label: string;
  value: string;
}

/** Optional server-sort controls rendered inside the filters popover. */
export interface FilterBarSortDefinition {
  fieldLabel: string;
  directionLabel: string;
  noneLabel: string;
  ascendingLabel: string;
  descendingLabel: string;
  options: readonly FilterBarSortOption[];
}

export interface FilterBarSort {
  field: string;
  direction: 'asc' | 'desc';
}

/**
 * A static-option select over a scalar — the original and default filter
 * shape. `kind` is optional so every existing definition compiles unchanged;
 * omitting it means exactly `kind: 'select'`.
 */
interface SelectFilterDefinition {
  kind?: 'select';
  key: string;
  label: string;
  options: readonly FilterOption[];
  /** Optional wording for the empty ("match everything") option; defaults to the translated `filters.all`. */
  allLabel?: string;
}

/**
 * A remote, searchable picker for filters whose option set is too large for a
 * static select — the owning tenant on cross-tenant lists, where hundreds of
 * candidates rule out `options` (R-101). Backed by `entity-select` over a
 * `list-dropdown` source; the emitted query value stays a scalar id.
 */
export interface EntityFilterDefinition {
  kind: 'entity';
  key: string;
  label: string;
  source: EntitySelectSource;
  /** Search-field placeholder; defaults to the translated `filters.selectPlaceholder`. */
  placeholder?: string;
}

interface TextFilterDefinition {
  kind: 'text';
  key: string;
  label: string;
  placeholder?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
}

export type FilterDefinition =
  SelectFilterDefinition | EntityFilterDefinition | TextFilterDefinition;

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

let nextFilterBarId = 0;

/** Matches `entity-select`'s own page size, so both resolve from the same window. */
const ENTITY_LOOKUP_PAGE_SIZE = 100;

/** The cross-tenant list filter the header's global tenant scope supersedes. */
const TENANT_FILTER_KEY = 'tenantId';

/**
 * List toolbar: pill-shaped triggers on the left (surface background, 1px
 * border, small icon + label) and a bordered search box on the right. All
 * controls share one recipe — white surface, 1px `var(--appControlBorderColor)` border, 8px
 * radius, 44px height — so the toolbar reads as a single family.
 *
 * Left pills:
 * - **Filters** (rendered only while `filters` is non-empty) opens a MatMenu
 *   popover with a Tagus create-dialog-style header, one stacked select per
 *   `FilterDefinition`, and a footer "Clear all filters" action that stays
 *   visible but disabled while no query value is set. The pill carries a
 *   chevron that flips while the popover is open plus a count badge while any
 *   popover filter is active, because the selects are hidden behind the
 *   popover. MatMenu is used over a hand-rolled CDK overlay for its free
 *   click-outside/Escape dismissal, focus handling, and RTL-aware positioning.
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
  imports: [
    BidiTranslateComponent,
    EntitySelectComponent,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatMenuModule,
    MatSelectModule,
    MatTooltipModule,
    TranslatePipe,
  ],
  template: `
    <div class="filter-bar-shell">
      <div
        class="filter-bar d-flex align-items-start flex-wrap"
        [class.filter-bar--no-search]="!searchable()"
      >
        <div class="filter-bar__group d-flex align-items-center">
          @if (hasPopoverContent()) {
            <button
              type="button"
              class="filter-bar__pill filter-bar__pill--filters"
              [class.is-open]="filtersOpen()"
              [attr.aria-label]="
                activeFilterCount() > 0
                  ? ('filters.titleWithCount' | translate: { count: activeFilterCount() })
                  : ('filters.title' | translate)
              "
              [matMenuTriggerFor]="filtersMenu"
              (menuOpened)="filtersOpen.set(true)"
              (menuClosed)="filtersOpen.set(false)"
            >
              <i class="ri-filter-3-line" aria-hidden="true"></i>
              <span class="filter-bar__pill-label">{{ 'filters.title' | translate }}</span>
              @if (activeFilterCount() > 0) {
                <span class="filter-bar__count" aria-hidden="true">{{ activeFilterCount() }}</span>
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
              <span class="filter-bar__pill-label">{{ 'filters.viewOptions' | translate }}</span>
            </button>
          }
        </div>

        <!-- Projected mat-menu (display: none) triggered by the View options pill. -->
        <ng-content select="[filterBarViewOptions]" />

        @if (searchable()) {
          <form
            class="filter-bar__search"
            [class.has-hint]="searchHint()"
            role="search"
            (submit)="$event.preventDefault()"
          >
            <input
              class="filter-bar__search-input d-block"
              type="search"
              [attr.aria-label]="searchLabel() | translate"
              [attr.aria-describedby]="searchHint() ? searchHintId : null"
              [placeholder]="searchLabel() | translate"
              [value]="query()['search'] ?? ''"
              (input)="onSearch(inputValue($event))"
            />
            <button
              type="submit"
              class="filter-bar__search-icon"
              [attr.aria-label]="searchLabel() | translate"
            >
              <i class="ri-search-line" aria-hidden="true"></i>
            </button>
            @if (searchHint(); as hint) {
              <button
                type="button"
                class="filter-bar__search-hint-icon"
                [attr.aria-label]="'filters.searchHelp' | translate"
                [matTooltip]="searchTooltip() || hint | translate"
              >
                <i class="ri-information-line" aria-hidden="true"></i>
              </button>
              <p class="filter-bar__search-hint" [attr.id]="searchHintId">
                {{ hint | translate }}
              </p>
            }
          </form>
        }
      </div>

      @if (activeChips().length > 0 || scopedTenantName() !== null) {
        <div class="filter-bar__chips" role="list" [attr.aria-label]="'filters.active' | translate">
          @if (scopedTenantName(); as tenant) {
            <!-- The header's global tenant scope stands in for this list's own
                 tenant filter; it is cleared from the header, not from here. -->
            <span
              class="filter-bar__chip filter-bar__chip--static"
              role="listitem"
              data-testid="filter-bar-tenant-scope"
            >
              <i class="ri-store-2-line" aria-hidden="true"></i>
              <span
                ><app-bidi-translate key="header.tenantScope.scopedChip" [params]="{ tenant }"
              /></span>
            </span>
          }
          @for (chip of activeChips(); track chip.key) {
            <button
              type="button"
              class="filter-bar__chip"
              role="listitem"
              [attr.aria-label]="'filters.clearChip' | translate: { label: chip.label }"
              [attr.title]="chip.label"
              (click)="clearChip(chip.key)"
            >
              <span class="filter-bar__chip-label">{{ chip.label }}</span>
              <i class="ri-close-line" aria-hidden="true"></i>
            </button>
          }
          @if (activeChips().length > 0) {
            <button
              type="button"
              class="filter-bar__chip filter-bar__chip--clear"
              (click)="clearAll()"
            >
              {{ clearLabel() | translate }}
            </button>
          }
        </div>
      }
    </div>

    <mat-menu #filtersMenu="matMenu" class="filter-bar-menu" [overlapTrigger]="false">
      <div
        class="filter-bar__panel"
        role="group"
        [attr.aria-label]="'filters.title' | translate"
        (click)="$event.stopPropagation()"
        (keydown)="$event.stopPropagation()"
      >
        <div class="filter-bar__header">
          <div class="filter-bar__header-title">
            <i class="ri-filter-3-line" aria-hidden="true"></i>
            <span>{{ 'filters.title' | translate }}</span>
            @if (activeFilterCount() > 0) {
              <span class="filter-bar__header-count" aria-hidden="true">{{
                activeFilterCount()
              }}</span>
            }
          </div>
        </div>
        <div class="filter-bar__body">
          @for (filter of visibleFilters(); track filter.key) {
            <div class="filter-bar__field" [class.is-active]="isFilterSet(filter.key)">
              @if (filter.kind === 'entity') {
                <!-- MatMenu binds arrow-key navigation and letter typeahead on its
                     panel; without this the autocomplete's own keystrokes would
                     move menu focus instead of reaching the input.
                     Compact entity-select: external label + no floating mat-label,
                     matching the static selects in this same 41px panel. -->
                <span class="filter-bar__label">{{ filter.label }}</span>
                <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus --
                 the wrapper is not interactive itself; the entity-select input
                 inside it owns focus and keyboard handling. The guards only stop
                 events from reaching MatMenu. -->
                <div
                  class="filter-bar__control"
                  (click)="$event.stopPropagation()"
                  (keydown)="$event.stopPropagation()"
                >
                  <app-entity-select
                    [compact]="true"
                    [label]="filter.label"
                    [placeholder]="filter.placeholder ?? ('filters.selectPlaceholder' | translate)"
                    [source]="filter.source"
                    [ngModel]="entityFilterValue(filter.key)"
                    (ngModelChange)="onFilterChange(filter.key, $event)"
                    (selectedOptionChange)="onEntityOptionChange(filter.key, $event)"
                  />
                </div>
              } @else if (filter.kind === 'text') {
                <label class="filter-bar__label" [attr.for]="filterInputId(filter.key)">
                  {{ filter.label }}
                </label>
                <div class="tagus-form-group without-icon filter-bar__control">
                  <mat-form-field appearance="fill" subscriptSizing="dynamic">
                    <input
                      matInput
                      type="text"
                      [id]="filterInputId(filter.key)"
                      [attr.dir]="filter.dir ?? 'auto'"
                      [value]="textFilterValue(filter.key)"
                      [attr.aria-label]="filter.label"
                      [placeholder]="filter.placeholder ?? ('filters.typeValue' | translate)"
                      (input)="onTextFilterInput(filter.key, inputValue($event))"
                      (click)="$event.stopPropagation()"
                      (keydown)="$event.stopPropagation()"
                    />
                  </mat-form-field>
                </div>
              } @else {
                <span class="filter-bar__label">{{ filter.label }}</span>
                <div class="tagus-form-group without-icon filter-bar__control">
                  <mat-form-field appearance="fill" subscriptSizing="dynamic">
                    <mat-select
                      panelClass="filter-bar-select-panel"
                      [value]="query()[filter.key] ?? null"
                      [aria-label]="filter.label"
                      [placeholder]="'filters.selectPlaceholder' | translate"
                      (selectionChange)="onFilterChange(filter.key, $event.value)"
                      (click)="$event.stopPropagation()"
                    >
                      <mat-option value="">{{
                        filter.allLabel ?? ('filters.all' | translate)
                      }}</mat-option>
                      @for (option of filter.options; track option.value) {
                        <mat-option [value]="option.value">{{ option.label }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                </div>
              }
            </div>
          }
          @if (sortDefinition(); as sortDefinition) {
            @if (filters().length > 0) {
              <div class="filter-bar__section-divider" aria-hidden="true"></div>
            }
            <div class="filter-bar__field" [class.is-active]="sort() !== null">
              <span class="filter-bar__label">{{ sortDefinition.fieldLabel }}</span>
              <div class="tagus-form-group without-icon filter-bar__control">
                <mat-form-field appearance="fill" subscriptSizing="dynamic">
                  <mat-select
                    data-testid="filter-sort-field"
                    panelClass="filter-bar-select-panel"
                    [value]="sort()?.field ?? ''"
                    [aria-label]="sortDefinition.fieldLabel"
                    (selectionChange)="onSortFieldChange($event.value)"
                    (click)="$event.stopPropagation()"
                  >
                    <mat-option value="">{{ sortDefinition.noneLabel }}</mat-option>
                    @for (option of sortDefinition.options; track option.value) {
                      <mat-option [value]="option.value">{{ option.label }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </div>
            </div>
            <div class="filter-bar__field" [class.is-active]="sort() !== null">
              <span class="filter-bar__label">{{ sortDefinition.directionLabel }}</span>
              <div class="tagus-form-group without-icon filter-bar__control">
                <mat-form-field appearance="fill" subscriptSizing="dynamic">
                  <mat-select
                    data-testid="filter-sort-direction"
                    panelClass="filter-bar-select-panel"
                    [value]="sort()?.direction ?? 'desc'"
                    [disabled]="sort() === null"
                    [aria-label]="sortDefinition.directionLabel"
                    (selectionChange)="onSortDirectionChange($event.value)"
                    (click)="$event.stopPropagation()"
                  >
                    <mat-option value="desc">{{ sortDefinition.descendingLabel }}</mat-option>
                    <mat-option value="asc">{{ sortDefinition.ascendingLabel }}</mat-option>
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
            <span>{{ clearLabel() | translate }}</span>
          </button>
        </div>
      </div>
    </mat-menu>
  `,
  styles: `
    /* Participate in the parent list toolbar flex so chips can sit on a
       full-width row under Filters/Search + Export/Create (see _list-toolbar.scss). */
    :host {
      display: contents;
    }

    .filter-bar-shell {
      display: contents;
    }

    /* Grow enough to sit Filters + Search on one row, but cap so a
       search-only toolbar (e.g. roles) does not stretch edge-to-edge. */
    .filter-bar {
      align-items: flex-start !important;
      order: 1;
      flex: 1 1 240px;
      max-width: 480px;
      min-width: 0;
      column-gap: 8px;
      row-gap: 8px;
    }

    .filter-bar--no-search {
      flex: 0 0 auto;
    }

    .filter-bar__group {
      flex: 0 0 auto;
      column-gap: 8px;
    }

    /* Bordered surface controls: pills and the search box share one recipe
       (white surface, 1px border, 8px radius, 44px height) so the toolbar
       reads as a single family. */
    .filter-bar__pill {
      display: inline-flex;
      align-items: center;
      column-gap: 8px;
      height: var(--appTouchTarget);
      padding-inline: 12px;
      background-color: var(--appControlSurfaceColor);
      border: 1px solid var(--appControlBorderColor);
      border-radius: var(--appRadiusControl);
      color: var(--appTextColor);
      font-size: var(--cj-text-md);
      font-weight: 400;
      line-height: 1;
      cursor: pointer;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__pill i {
      font-size: var(--cj-text-base);
      line-height: 1;
    }

    .filter-bar__pill:hover,
    .filter-bar__pill.is-open {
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
      border-radius: var(--cj-radius-sm);
      background-color: var(--appAccentFillColor);
      color: var(--cj-on-accent);
      font-size: var(--cj-text-xs);
      font-weight: 500;
    }

    .filter-bar__chevron {
      font-size: var(--cj-text-lg);
      margin-inline-end: -4px;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__pill.is-open .filter-bar__chevron {
      transform: rotate(180deg);
    }

    .filter-bar__pill:focus-visible,
    .filter-bar__chip:focus-visible,
    .filter-bar__clear:focus-visible {
      color: var(--heraBlueColor);
      border-color: var(--heraBlueColor);
    }

    /* Fill leftover space inside .filter-bar (next to Filters pills) without
       exceeding a comfortable control width on wide headers. */
    .filter-bar__search {
      align-self: flex-start;
      margin-block: 0;
      position: relative;
      flex: 1 1 200px;
      width: auto;
      min-width: 160px;
      max-width: 280px;
      margin-inline-start: 0;
    }

    .filter-bar__search.has-hint .filter-bar__search-input {
      padding-inline-end: 44px;
    }

    .filter-bar__search-hint {
      margin: var(--appSpace1) 0 0;
      color: var(--appMutedTextColor);
      font-size: var(--appTextMeta);
      line-height: 1.5;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .filter-bar__search-input {
      width: 100%;
      height: var(--cj-size-control);
      padding-inline: 40px 12px;
      background-color: var(--appControlSurfaceColor);
      border: 1px solid var(--appControlBorderColor);
      border-radius: var(--appRadiusControl);
      color: var(--appHeadingColor);
      font-size: var(--cj-text-md);
      outline: 0;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__search-input::placeholder {
      color: var(--appMutedTextColor);
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__search-input:focus-visible {
      /* The app-wide 2px accent ring with 2px offset (styles/_motion.scss). */
      border-color: var(--cj-accent);
      outline: 2px solid var(--cj-focus);
      outline-offset: 2px;
    }

    .filter-bar__search-icon {
      position: absolute;
      inset-block-start: calc(var(--appTouchTarget) / 2);
      inset-inline-start: 13px;
      transform: translateY(-50%);
      display: inline-flex;
      padding: 0;
      border: 0;
      background-color: transparent;
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-base);
      line-height: 1;
      cursor: pointer;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__search-icon:hover {
      color: var(--appHeadingColor);
    }

    .filter-bar__search-hint-icon {
      position: absolute;
      inset-block-start: calc(var(--appTouchTarget) / 2);
      inset-inline-end: 4px;
      transform: translateY(-50%);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 36px;
      block-size: 36px;
      padding: 0;
      border: 0;
      border-radius: var(--cj-radius-xs);
      background: transparent;
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-md);
      line-height: 1;
      cursor: help;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__search-hint-icon:hover {
      color: var(--appHeadingColor);
    }
    .filter-bar__search-hint-icon:focus-visible {
      outline: 2px solid var(--appFocusRingColor);
      outline-offset: -2px;
    }

    .filter-bar__chips {
      order: 3;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      flex: 1 0 100%;
      width: 100%;
      margin-block-start: 2px;
      padding-block-start: 12px;
      border-block-start: 1px solid var(--appBorderColor);
    }

    .filter-bar__chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      min-height: 32px;
      padding-inline: 10px;
      border: 1px solid var(--appControlBorderColor);
      border-radius: var(--appRadiusControl);
      background-color: var(--appControlSurfaceColor);
      color: var(--appTextColor);
      font-size: var(--cj-text-sm);
      line-height: 1.2;
      cursor: pointer;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__chip span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .filter-bar__chip:hover,
    .filter-bar__chip--clear:hover {
      color: var(--heraBlueColor);
      border-color: var(--heraBlueColor);
    }

    .filter-bar__chip--clear {
      border-style: dashed;
      font-weight: 500;
    }

    .filter-bar__chip--static {
      cursor: default;
      color: var(--heraBlueColor);
      border-color: var(--heraBlueColor);
      background-color: var(--appNeutralSoftColor);
      font-weight: 500;
    }

    .filter-bar__chip--static i {
      font-size: var(--cj-text-md);
      line-height: 1;
    }

    /* Popover content; lives in the MatMenu overlay. Panel chrome
       (radius, shadow, border, dark surface) is global .filter-bar-menu
       — same pattern as Tagus .monthMenu — because the overlay sits
       outside the host and host-context dark overrides are unreliable. */
    .filter-bar__panel {
      display: flex;
      flex-direction: column;
      width: 300px;
      max-width: calc(100vw - 48px);
    }

    /* Tagus create-dialog title bar: muted strip, title + icon. */
    .filter-bar__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 18px;
      background-color: var(--appMutedSurfaceColor);
      border-bottom: 1px solid var(--appBorderColor);
    }

    .filter-bar__header-title {
      display: inline-flex;
      align-items: center;
      column-gap: 8px;
      color: var(--appHeadingColor);
      font-size: var(--cj-text-md);
      font-weight: 500;
      line-height: 1;
    }

    .filter-bar__header-title i {
      font-size: var(--cj-text-base);
      color: var(--heraBlueColor);
    }

    .filter-bar__header-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding-inline: 5px;
      border-radius: var(--cj-radius-sm);
      background-color: var(--appAccentFillColor);
      color: var(--cj-on-accent);
      font-size: var(--cj-text-xs);
      font-weight: 500;
    }

    .filter-bar__body {
      display: grid;
      row-gap: 16px;
      max-height: 340px;
      overflow-y: auto;
      padding: 18px;
    }

    .filter-bar__section-divider {
      height: 1px;
      background-color: var(--appBorderColor);
    }

    /* Stacked Tagus form-group: label above control (not cramped side-by-side). */
    .filter-bar__field {
      display: grid;
      row-gap: 8px;
    }

    .filter-bar__label {
      margin: 0;
      color: var(--appHeadingColor);
      font-size: var(--cj-text-sm);
      font-weight: 500;
      line-height: 1.2;
    }

    .filter-bar__field.is-active .filter-bar__label {
      color: var(--heraBlueColor);
    }

    .filter-bar__control {
      width: 100%;
      margin-bottom: 0;
    }

    .filter-bar__control mat-form-field {
      width: 100%;
    }

    /* Filter-panel fields: quiet filled style — no drawn border, soft surface
       tint, hairline underline on hover only. Focus keeps the house blue
       underline + halo. Sits inside a popover panel, so the heavy 1px box
       (the global .tagus-form-group treatment) reads as clutter here. */
    .filter-bar__control {
      .mat-mdc-text-field-wrapper {
        border: none;
        border-radius: var(--cj-radius-sm);
        background-color: color-mix(in srgb, var(--appBorderColor) 30%, transparent);
        transition:
          background-color var(--app-motion-duration) var(--app-motion-ease),
          box-shadow var(--app-motion-duration) var(--app-motion-ease);
      }

      &:hover .mat-mdc-text-field-wrapper:not(:focus-within) {
        background-color: color-mix(in srgb, var(--appBorderColor) 45%, transparent);
      }

      .mat-mdc-form-field.mat-focused .mat-mdc-text-field-wrapper,
      .mat-mdc-form-field:has(:focus-visible) .mat-mdc-text-field-wrapper {
        background-color: color-mix(in srgb, var(--heraBlueColor) 6%, transparent);
        box-shadow: var(--appCardShadow);
      }
    }

    .filter-bar__footer {
      padding: 12px 18px 16px;
      border-top: 1px solid var(--appBorderColor);
    }

    .filter-bar__clear {
      display: flex;
      align-items: center;
      justify-content: center;
      column-gap: 8px;
      width: 100%;
      min-height: 40px;
      padding: 8px 12px;
      background-color: transparent;
      border: 1px solid var(--appControlBorderColor);
      border-radius: var(--appRadiusControl);
      color: var(--appTextColor);
      font-size: var(--cj-text-md);
      font-weight: 500;
      cursor: pointer;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease);
    }

    .filter-bar__chip-label {
      min-inline-size: 0;
      max-inline-size: 40ch;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      unicode-bidi: isolate;
    }

    .filter-bar__clear i {
      font-size: var(--cj-text-base);
      line-height: 1;
    }

    .filter-bar__clear:not(:disabled):hover {
      border-color: var(--heraBlueColor);
      color: var(--heraBlueColor);
    }

    .filter-bar__clear:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    @media (max-width: 767px) {
      .filter-bar {
        flex: 1 1 100%;
        width: 100%;
        max-width: none;
      }

      .filter-bar__group {
        width: 100%;
      }

      .filter-bar__pill {
        flex: 1 1 auto;
        justify-content: center;
      }

      .filter-bar__search {
        width: 100%;
        max-width: none;
        margin-inline-start: 0;
      }
    }

    /* Dark theme needs no overrides: surfaces, borders and text roles are
       tokens that flip under body.dark-theme (styles/_tokens.scss). */
  `,
})
export class FilterBarComponent {
  private readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly tenantScope = inject(TenantScopeService);
  /**
   * Filters the user can actually operate: a parent's fixed scope and, while
   * the header's global tenant scope is active, the list's own `tenantId`
   * picker are hidden — the scope is applied on the wire by
   * `tenantScopeInterceptor`, and two controls over one param would fight.
   */
  readonly visibleFilters = computed(() =>
    this.filters().filter(
      (filter) =>
        !(filter.key in (this.relatedScope ?? {})) &&
        !(filter.key === TENANT_FILTER_KEY && this.tenantScope.isScoped()),
    ),
  );
  /** The scoped tenant name when it replaces this list's `tenantId` filter; otherwise `null`. */
  readonly scopedTenantName = computed<string | null>(() => {
    if (!this.filters().some((filter) => filter.key === TENANT_FILTER_KEY)) {
      return null;
    }
    if (TENANT_FILTER_KEY in (this.relatedScope ?? {})) {
      return null;
    }
    return this.tenantScope.tenant()?.name ?? null;
  });
  private readonly destroyRef = inject(DestroyRef);
  /** Unique per instance so several filter bars can coexist on one page. */
  readonly searchHintId = `filter-bar-search-hint-${nextFilterBarId++}`;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private lastIncoming: FilterBarQuery = {};
  /** Entity keys with a name lookup in flight, so an effect re-run cannot double-fetch. */
  private readonly pendingEntityLookups = new Set<string>();

  /** Optional readable labels for externally scoped filters; values on the wire stay unchanged. */
  readonly chipLabels = input<Readonly<Record<string, string>>>({});
  readonly badgeExcludedKeys = input<readonly string[]>([]);
  readonly searchLabel = input('filters.search');
  readonly clearLabel = input('filters.clearAll');
  /**
   * Optional i18n key rendered as a small hint under the search box — for
   * resources whose search matches more than the visible columns suggest
   * (the tenant list matches email and phone it does not display).
   */
  readonly searchTooltip = input<string | null>(null);
  readonly searchHint = input<string | null>(null);
  /**
   * Set to `false` for a resource whose backend filter implements **no**
   * `search()` method. Almost every admin list has one, so the box is on by
   * default; Invoices is the exception (`InvoiceFilter` has only `status`,
   * `invoiceableType` and `issuedAtRange`).
   *
   * Rendering it anyway would be a dead control: the feature's list-params
   * builder never puts `search` on the wire, so a typed query would silently
   * do nothing — and the backend forwards `$request->query()` wholesale, so an
   * unimplemented key is discarded rather than rejected. Hiding it is the only
   * honest option (CLAUDE.md: never advertise control an endpoint lacks).
   */
  readonly searchable = input(true);
  readonly filters = input<readonly FilterDefinition[]>([]);
  readonly initialQuery = input<FilterBarQuery>({});
  readonly sortDefinition = input<FilterBarSortDefinition | null>(null);
  readonly sort = input<FilterBarSort | null>(null);
  readonly queryChange = output<FilterBarQuery>();
  readonly sortChange = output<FilterBarSort | null>();

  readonly query = signal<FilterBarQuery>({});

  /**
   * Display names for the currently selected entity options, keyed by filter
   * key. Entity definitions carry no static options to label a chip from, so
   * the picker reports each selection through `selectedOptionChange` and the
   * chip reads the name back here (R-101).
   */
  readonly entityOptionNames = signal<Record<string, string>>({});

  /** Whether the filters popover is open; flips the pill's chevron. */
  readonly filtersOpen = signal(false);

  readonly hasPopoverContent = computed(
    () => this.visibleFilters().length > 0 || this.sortDefinition() !== null,
  );

  /** The consumer's projected View options menu, if any. */
  readonly viewOptionsSlot = contentChild(FilterBarViewOptionsDirective);

  /** How many popover filters hold a value; the search box is excluded because it stays visible. */
  readonly activeFilterCount = computed(
    () =>
      this.visibleFilters().filter((filter) => {
        const value = this.query()[filter.key];
        return (
          value !== undefined && value !== '' && !this.badgeExcludedKeys().includes(filter.key)
        );
      }).length,
  );

  readonly activeChips = computed(() => {
    const chips: { key: string; label: string }[] = [];
    const current = this.query();
    const search = current['search'];
    if (typeof search === 'string' && search !== '') {
      chips.push({ key: 'search', label: search });
    }

    for (const filter of this.visibleFilters()) {
      const value = current[filter.key];
      if (value === undefined || value === '') {
        continue;
      }

      const label = this.chipLabels()[filter.key];
      if (label) {
        chips.push({ key: filter.key, label });
        continue;
      }

      if (filter.kind === 'entity') {
        // No static options — the resolved name comes from the picker; until
        // it resolves (or when the id is unresolvable) fall back to the id.
        const name = this.entityOptionNames()[filter.key];
        chips.push({ key: filter.key, label: `${filter.label}: ${name ?? `#${value}`}` });
        continue;
      }

      if (filter.kind === 'text') {
        chips.push({ key: filter.key, label: `${filter.label}: ${String(value)}` });
        continue;
      }

      const option = filter.options.find((entry) => entry.value === value);
      chips.push({
        key: filter.key,
        label: `${filter.label}: ${option?.label ?? String(value)}`,
      });
    }

    return chips;
  });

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

    // An entity filter's display name normally arrives from the picker's
    // `selectedOptionChange`. But the picker lives inside the filters popover,
    // which MatMenu does not instantiate until it is opened — so a filtered URL
    // opened cold would show `Tenant: #5` until the operator clicked Filters.
    // Resolve those labels up front instead (R-101).
    effect(() => {
      const filters = this.visibleFilters();
      const query = this.query();

      untracked(() => {
        filters.forEach((filter) => {
          if (filter.kind !== 'entity') {
            return;
          }

          const value = query[filter.key];
          if (typeof value !== 'number' || this.entityOptionNames()[filter.key] !== undefined) {
            return;
          }

          this.resolveEntityName(filter, value);
        });
      });
    });
  }

  /** One-shot lookup of an id's display name, for a chip the picker never rendered. */
  private resolveEntityName(filter: EntityFilterDefinition, value: number): void {
    if (this.pendingEntityLookups.has(filter.key)) {
      return;
    }
    this.pendingEntityLookups.add(filter.key);

    filter
      .source({ per_page: ENTITY_LOOKUP_PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.pendingEntityLookups.delete(filter.key);
          const match = page?.items.find((option) => option.id === value);
          if (match) {
            this.onEntityOptionChange(filter.key, match);
          }
        },
        error: () => this.pendingEntityLookups.delete(filter.key),
      });
  }

  hasActiveFilters(): boolean {
    return Object.keys(this.query()).length > 0;
  }

  /** True when a popover filter key holds a non-empty value (for active-field chrome). */
  isFilterSet(key: string): boolean {
    const value = this.query()[key];
    return value !== undefined && value !== '';
  }

  onSearch(value: string): void {
    this.clearTimer();
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.patchQuery('search', value.trim() || undefined);
    }, 300);
  }

  onFilterChange(key: string, value: FilterValue | '' | null): void {
    // Entity pickers emit `null` while the operator types away a selection;
    // that is "no filter", the same as the select's empty option.
    this.patchQuery(key, value === '' || value === null ? undefined : value);
  }

  onTextFilterInput(key: string, value: string): void {
    this.patchQuery(key, value.trim() || undefined);
  }

  onSortFieldChange(field: string): void {
    if (!field) {
      this.sortChange.emit(null);
      return;
    }

    this.sortChange.emit({ field, direction: this.sort()?.direction ?? 'desc' });
  }

  onSortDirectionChange(direction: string): void {
    const current = this.sort();
    if (current && (direction === 'asc' || direction === 'desc')) {
      this.sortChange.emit({ ...current, direction });
    }
  }

  /** Records (or clears) an entity option's display name for chip labelling. */
  onEntityOptionChange(key: string, option: DropdownOption | null): void {
    this.entityOptionNames.update((names) => {
      const next = { ...names };
      if (option) {
        next[key] = option.name;
      } else {
        delete next[key];
      }
      return next;
    });
  }

  /** The scalar value an entity picker is bound to; only numeric ids apply. */
  entityFilterValue(key: string): number | null {
    const value = this.query()[key];
    return typeof value === 'number' ? value : null;
  }

  clearChip(key: string): void {
    this.patchQuery(key, undefined);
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

  textFilterValue(key: string): string {
    const value = this.query()[key];
    return typeof value === 'string' ? value : '';
  }

  filterInputId(key: string): string {
    return `${this.searchHintId}-${key}`;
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
