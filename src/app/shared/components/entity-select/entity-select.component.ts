import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { DEFAULT_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import { FieldErrorStateDirective } from '@shared/forms/field-error-state.directive';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription, finalize, map, switchMap, timer } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { fieldError } from '@shared/forms/form-errors';

export interface EntitySelectQuery {
  search?: string;
  per_page: number;
  page?: number;
}

export type EntitySelectSource = ((
  query: EntitySelectQuery,
) => Observable<Paginated<DropdownOption> | undefined>) & {
  resolve?: (id: number) => Observable<DropdownOption | undefined>;
};

let nextEntitySelectId = 0;

/** Sentinel: `null` and `undefined` are both legitimate reload-token values. */
const PREVIOUS_OPTION_PAGE = Symbol('entity-select.previousPage');
const NEXT_OPTION_PAGE = Symbol('entity-select.nextPage');

const UNSET_RELOAD_TOKEN = Symbol('entity-select.reloadToken.unset');

/**
 * Remote entity picker in the Tagus select wrapper (`.tagus-form-group
 * without-icon`). The input stays a `mat-autocomplete`: options come from the
 * backend's `list-dropdown` endpoints with server-side search, which a static
 * `mat-select` cannot express.
 */
@Component({
  selector: 'app-entity-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    FieldErrorStateDirective,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    TranslatePipe,
  ],
  template: `
    <div
      class="tagus-form-group without-icon entity-select"
      [class.entity-select--compact]="compact()"
    >
      @if (!compact()) {
        <label class="app-field-label" [attr.for]="inputId">{{ label() }}</label>
      }
      <mat-form-field appearance="fill" subscriptSizing="dynamic" [hideRequiredMarker]="compact()">
        <input
          matInput
          [appFieldErrorState]="!compact() && !!errorMessage()"
          type="text"
          [id]="inputId"
          [value]="searchText()"
          [disabled]="disabled()"
          [required]="required()"
          [attr.aria-label]="label()"
          [attr.placeholder]="compactPlaceholder()"
          [matAutocomplete]="autocomplete"
          #autocompleteTrigger="matAutocompleteTrigger"
          [attr.aria-busy]="loading() ? 'true' : null"
          [attr.aria-describedby]="compact() && errorMessage() ? errorId : null"
          [attr.aria-invalid]="errorMessage() ? 'true' : null"
          (input)="onSearchInput($event)"
          (pointerdown)="interacted = true"
          (keydown)="onSearchKeydown($event)"
          (blur)="onBlur()"
        />
        @if (loading()) {
          <mat-spinner matSuffix diameter="18" [attr.aria-label]="'loading.skeleton' | translate" />
        } @else {
          <!-- Same caret family as mat-select; toggles the panel closed without a pick. -->
          <i
            matSuffix
            class="ri-arrow-down-s-line entity-select__chevron"
            aria-hidden="true"
            (mousedown)="$event.preventDefault()"
            (click)="togglePanel($event)"
          ></i>
        }

        <mat-autocomplete
          #autocomplete="matAutocomplete"
          [displayWith]="displayOption"
          (opened)="onAutocompleteOpened()"
          (closed)="onAutocompleteClosed()"
          (optionSelected)="selectOption($event.option.value)"
        >
          @if (!loading() && options().length === 0) {
            <mat-option disabled>
              {{ 'entitySelect.noMatches' | translate }}
            </mat-option>
          }
          @if (!loading() && optionPage() > 1) {
            <mat-option [value]="previousOptionPage">{{
              'paginator.previousPage' | translate
            }}</mat-option>
          }
          @for (option of options(); track option.id) {
            <mat-option [value]="option">
              <span class="entity-select__option">
                @if (option.image_url; as imageUrl) {
                  <img appImage appImagePlaceholder [src]="imageUrl" alt="" />
                }
                <span>{{ option.name }}</span>
              </span>
            </mat-option>
          }
          @if (!loading() && optionPage() < optionLastPage()) {
            <mat-option [value]="nextOptionPage">{{ 'paginator.nextPage' | translate }}</mat-option>
          }
        </mat-autocomplete>

        @if (!compact() && errorMessage(); as message) {
          <mat-error class="entity-select__error" [id]="errorId" role="alert">{{
            message | translate
          }}</mat-error>
        }
      </mat-form-field>
    </div>
    @if (compact() && errorMessage(); as message) {
      <p class="entity-select__error" [id]="errorId" role="alert">{{ message | translate }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    .entity-select mat-form-field {
      width: 100%;
    }

    .entity-select__option {
      display: inline-flex;
      align-items: center;
      min-width: 0;
      gap: 8px;
    }

    .entity-select__option img {
      width: 24px;
      height: 24px;
      flex: 0 0 auto;
      border-radius: 50%;
      object-fit: cover;
    }

    .entity-select__chevron {
      color: var(--paragraphColor);
      font-size: var(--cj-text-lg);
      line-height: 1;
      cursor: pointer;
    }

    .entity-select__error {
      margin: 4px 0 0;
      color: var(--dangerColor);
      font-size: var(--mat-form-field-subscript-text-size, 0.75rem);
      font-weight: var(--mat-form-field-subscript-text-weight, 400);
      line-height: var(--mat-form-field-subscript-text-line-height, 1rem);
    }
  `,
})
export class EntitySelectComponent implements ControlValueAccessor, OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });
  private readonly autocompleteTrigger = viewChild.required(MatAutocompleteTrigger);
  private requestSubscription: Subscription | null = null;
  /**
   * Kept apart from `requestSubscription`: the option-list load and the
   * resolve-a-stored-id-to-its-label fetch race on mount, and sharing one
   * handle let whichever started second cancel the other. When the resolve
   * lost that race its `#id` fallback never ran either, so a picker holding an
   * unresolvable id rendered blank instead of showing anything at all.
   */
  private resolveSubscription: Subscription | null = null;
  /** Removes the capture-phase outside listener attached while the panel is open. */
  private detachOutsideClose: (() => void) | null = null;
  private initialized = false;
  private pendingResolveId: number | null = null;
  /**
   * The last value handed to `onChange` — picked, typed-away, or cleared here.
   * `writeValue` echoes from a parent bound with `[ngModel]` carry this value
   * back; re-applying them would wipe the text the operator is typing, so
   * writes equal to it are dropped.
   */
  private lastEmittedValue: number | null = null;
  /** Distinguishes the reload effect's mount run from a genuine token change. */
  private lastReloadToken: unknown = UNSET_RELOAD_TOKEN;

  readonly label = input.required<string>();
  readonly placeholder = input<string>('');
  readonly source = input.required<EntitySelectSource>();
  /** Display information for a stored value that may be absent from the option list. */
  readonly selectedOptionHint = input<DropdownOption | null>(null);
  readonly required = input(false);
  /**
   * Filter-bar / toolbar mode: hide the outer label and mat-label, and use an
   * input placeholder only while empty. Compact 41px fields (filter popover)
   * have no room for a floating label, which otherwise stacks on the value.
   * The parent supplies the visible field label (e.g. `filter-bar__label`).
   */
  readonly compact = input(false);
  /**
   * Opt-in refetch trigger. Options are otherwise loaded once on init and on
   * every search keystroke, which is right for a picker whose option set is
   * fixed — but wrong for one scoped to a parent selection: changing the
   * country must reload the states.
   *
   * Pass any value that changes when the option set should change (a parent id
   * works). Left at its default, this component behaves exactly as before.
   */
  readonly reloadToken = input<unknown>(null);

  /**
   * Emits the `DropdownOption` behind every value this component settles on —
   * picked by hand, resolved from a programmatic id, or `null` when cleared.
   * Consumers that must label an id they never saw selected (the filter bar's
   * entity chips, R-101) subscribe here instead of re-resolving it themselves.
   */
  readonly selectedOptionChange = output<DropdownOption | null>();

  readonly options = signal<readonly DropdownOption[]>([]);
  readonly optionPage = signal(1);
  readonly optionLastPage = signal(1);
  readonly previousOptionPage = PREVIOUS_OPTION_PAGE;
  readonly nextOptionPage = NEXT_OPTION_PAGE;
  private optionQuery: EntitySelectQuery = { per_page: DEFAULT_PAGE_SIZE };
  private readonly loadingOptions = signal(false);
  private readonly resolvingLabel = signal(false);
  readonly loading = computed(() => this.loadingOptions() || this.resolvingLabel());
  readonly selectedId = signal<number | null>(null);
  readonly searchText = signal('');
  readonly disabled = signal(false);
  readonly inputId = `entity-select-${nextEntitySelectId}`;
  readonly errorId = `entity-select-error-${nextEntitySelectId++}`;

  /** Compact mode only: placeholder while empty; omit the attribute otherwise. */
  compactPlaceholder(): string | null {
    return this.compact() && !this.searchText() ? this.placeholder() || null : null;
  }

  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }

    effect(() => {
      const token = this.reloadToken();
      untracked(() => {
        // ngOnInit owns the first load. This effect also runs once on mount,
        // so the first token is recorded rather than acted on — otherwise
        // every instance would issue the same request twice.
        const isFirstRun = this.lastReloadToken === UNSET_RELOAD_TOKEN;
        this.lastReloadToken = token;

        if (isFirstRun || !this.initialized) {
          return;
        }

        if (this.selectedId() == null) this.searchText.set('');
        this.loadOptions();
      });
    });

    effect(() => {
      const hint = this.selectedOptionHint();
      if (hint && hint.id === this.selectedId()) {
        untracked(() => this.applyPendingSelection([hint]));
      }
    });

    this.destroyRef.onDestroy(() => {
      this.requestSubscription?.unsubscribe();
      this.resolveSubscription?.unsubscribe();
      this.detachOutsideClose?.();
    });
  }

  ngOnInit(): void {
    this.watchControlState();
    this.loadOptions();
    this.initialized = true;
  }

  writeValue(value: number | null): void {
    if (value === this.lastEmittedValue) {
      return;
    }

    this.resolveSubscription?.unsubscribe();
    this.lastEmittedValue = value;
    this.selectedId.set(value);
    if (value == null) {
      this.pendingResolveId = null;
      this.searchText.set('');
      this.selectedOptionChange.emit(null);
      return;
    }

    const hint = this.selectedOptionHint();
    const known =
      this.options().find((option) => option.id === value) ?? (hint?.id === value ? hint : null);
    if (known) {
      this.pendingResolveId = null;
      this.searchText.set(known.name);
      this.selectedOptionChange.emit(known);
      return;
    }

    this.pendingResolveId = value;
    this.resolveSelectedLabel(value);
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    this.interacted = true;
    if (event.key !== 'Enter' || event.isComposing) return;

    // Material only prevents implicit submission when an option is active.
    if (this.loadingOptions() || this.autocompleteTrigger().panelOpen) {
      event.preventDefault();
    }
  }

  onSearchInput(event: Event): void {
    this.interacted = true;
    const inputElement = event.target as HTMLInputElement;
    const hadSelection = this.selectedId() !== null;
    this.resolveSubscription?.unsubscribe();
    this.searchText.set(inputElement.value);
    this.selectedId.set(null);
    this.pendingResolveId = null;
    this.lastEmittedValue = null;
    this.onChange(null);
    if (hadSelection) this.selectedOptionChange.emit(null);
    this.loadOptions(toEntitySelectQuery(inputElement.value), true);
  }

  selectOption(option: DropdownOption | symbol): void {
    if (typeof option === 'symbol') {
      const page = this.optionPage() + (option === NEXT_OPTION_PAGE ? 1 : -1);
      this.loadOptions({ ...this.optionQuery, page });
      queueMicrotask(() => this.autocompleteTrigger().openPanel());
      return;
    }

    this.resolveSubscription?.unsubscribe();
    this.selectedId.set(option.id);
    this.pendingResolveId = null;
    this.searchText.set(option.name);
    this.lastEmittedValue = option.id;
    this.onChange(option.id);
    this.selectedOptionChange.emit(option);
    this.markTouched();
  }

  /**
   * MatAutocomplete writes the selected `mat-option` value into the input.
   * Options are full {@link DropdownOption} objects — without this mapper the
   * trigger shows `[object Object]` (and leaves the floating label overlapping).
   */
  readonly displayOption = (value: DropdownOption | string | symbol | null): string => {
    if (typeof value === 'symbol') return this.searchText();
    if (value == null || value === '') {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    return value.name;
  };

  /**
   * MatAutocomplete's outside-click stream ignores events while the input still
   * has focus. Nested in a MatMenu (every filter-bar popover), clicks on
   * non-focusable chrome leave focus on the input — so the panel never closes
   * without a selection. Capture-phase pointerdown closes regardless of focus
   * and does not dismiss the parent menu.
   */
  onAutocompleteOpened(): void {
    this.detachOutsideClose?.();

    const onPointerDown = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (this.host.nativeElement.contains(target)) {
        return;
      }
      if (target instanceof Element && target.closest('.mat-mdc-autocomplete-panel')) {
        return;
      }
      this.autocompleteTrigger().closePanel();
    };

    // Skip the same gesture that opened the panel.
    queueMicrotask(() => {
      document.addEventListener('mousedown', onPointerDown, true);
      document.addEventListener('touchstart', onPointerDown, true);
      this.detachOutsideClose = () => {
        document.removeEventListener('mousedown', onPointerDown, true);
        document.removeEventListener('touchstart', onPointerDown, true);
        this.detachOutsideClose = null;
      };
    });
  }

  onAutocompleteClosed(): void {
    this.detachOutsideClose?.();
  }

  /** Chevron mirrors mat-select: dismiss without picking, or open when closed. */
  togglePanel(event: Event): void {
    this.interacted = true;
    event.preventDefault();
    event.stopPropagation();
    if (this.disabled()) {
      return;
    }

    const trigger = this.autocompleteTrigger();
    if (trigger.panelOpen) {
      trigger.closePanel();
      return;
    }

    const input = this.host.nativeElement.querySelector(
      `#${this.inputId}`,
    ) as HTMLInputElement | null;
    input?.focus();
    trigger.openPanel();
  }

  /** Dialog autofocus alone is not a user interaction. */
  interacted = false;
  onBlur(): void {
    if (this.interacted) this.markTouched();
  }

  markTouched(): void {
    this.onTouched();
  }

  errorMessage(): string | null {
    const control = this.ngControl?.control;
    return control ? fieldError(control) : null;
  }

  private watchControlState(): void {
    this.ngControl?.control?.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.changeDetector.markForCheck());
  }

  private loadOptions(
    query: EntitySelectQuery = { per_page: DEFAULT_PAGE_SIZE },
    debounce = false,
  ): void {
    // Stop the old request immediately. Only the new search waits for typing to settle.
    this.requestSubscription?.unsubscribe();
    this.optionQuery = query;
    this.options.set([]);
    this.loadingOptions.set(true);
    const request = debounce
      ? timer(300).pipe(switchMap(() => this.source()(query)))
      : this.source()(query);
    this.requestSubscription = request
      .pipe(finalize(() => this.loadingOptions.set(false)))
      .subscribe({
        next: (page) => {
          const actualPage = page?.pagination.current_page ?? 1;
          this.optionPage.set(actualPage);
          // Stop at the returned page if an older source omits page support.
          this.optionLastPage.set(
            actualPage === (query.page ?? 1) ? (page?.pagination.last_page ?? 1) : 1,
          );
          const items = page?.items ?? [];
          this.options.set(items);
          this.applyPendingSelection(items);
        },
        // A failed lookup (tunnel hiccup, 502, renewal race) must not surface
        // as the global "Something went wrong." toast — the picker just shows
        // an empty option list until the next keystroke re-queries.
        error: () => {
          this.optionPage.set(1);
          this.optionLastPage.set(1);
          this.options.set([]);
        },
      });
  }

  private resolveSelectedLabel(id: number): void {
    this.resolvingLabel.set(true);
    const source = this.source();
    const request = source.resolve
      ? source.resolve(id)
      : source({ per_page: DEFAULT_PAGE_SIZE }).pipe(
          map((page) => page?.items.find((item) => item.id === id)),
        );
    this.resolveSubscription = request
      .pipe(finalize(() => this.resolvingLabel.set(false)))
      .subscribe({
        next: (option) => {
          if (this.pendingResolveId !== id) return;
          if (option?.id === id) this.applyPendingSelection([option]);
          else this.searchText.set('#' + id);
        },
        error: () => {
          if (this.pendingResolveId === id) this.searchText.set('#' + id);
        },
      });
  }

  private applyPendingSelection(items: readonly DropdownOption[]): void {
    const pending = this.pendingResolveId;
    if (pending == null) {
      return;
    }

    const match = items.find((item) => item.id === pending);
    if (match) {
      this.searchText.set(match.name);
      this.pendingResolveId = null;
      this.selectedOptionChange.emit(match);
    }
  }
}

function toEntitySelectQuery(searchText: string): EntitySelectQuery {
  const search = searchText.trim();
  return search ? { search, per_page: DEFAULT_PAGE_SIZE } : { per_page: DEFAULT_PAGE_SIZE };
}
