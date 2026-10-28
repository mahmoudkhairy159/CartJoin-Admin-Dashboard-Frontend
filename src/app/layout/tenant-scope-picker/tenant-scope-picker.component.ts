import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { personInitials } from '@shared/utils/person-initials';

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Header pill that sets the global tenant scope (`TenantScopeService`).
 *
 * Trigger chrome follows Tagus's header `.date-btn` (same height, border,
 * radius and type) so it reads as a sibling of the date chip it sits next
 * to; the dropdown is Tagus's `.menu-dropdown` with a search field on top.
 * Rows are real `mat-menu-item`s so MatMenu's arrow-key navigation and
 * Escape-to-close apply; the search input stops the keys MatMenu would
 * otherwise treat as typeahead.
 *
 * Trigger styles live in `styles/_header.scss` and panel styles in
 * `styles/_overlays.scss` — the panel renders in the CDK overlay, outside
 * this component's DOM, so emulated encapsulation could never reach it.
 */
@Component({
  selector: 'app-tenant-scope-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [MatMenuModule, TranslatePipe],
  template: `
    <div class="tenant-scope" [class.is-scoped]="scope.isScoped()">
      <button
        type="button"
        class="tenant-scope-btn main-color fw-semibold position-relative"
        data-testid="tenant-scope-trigger"
        [matMenuTriggerFor]="menu"
        [attr.aria-label]="triggerAriaLabel()"
        (menuOpened)="onOpened()"
        (menuClosed)="open.set(false)"
      >
        @if (scope.tenant(); as tenant) {
          <span class="tenant-scope-avatar" aria-hidden="true">
            @if (tenant.image_url) {
              <img [src]="tenant.image_url" alt="" />
            } @else {
              {{ initials(tenant.name) }}
            }
          </span>
        } @else {
          <i class="ri-store-2-line tenant-scope-icon" aria-hidden="true"></i>
        }
        <span class="tenant-scope-label">
          @if (scope.tenant(); as tenant) {
            <bdi>{{ tenant.name }}</bdi>
          } @else {
            {{ 'header.tenantScope.all' | translate }}
          }
        </span>
        <i
          class="ri-arrow-down-s-line tenant-scope-chevron"
          [class.is-open]="open()"
          aria-hidden="true"
        ></i>
      </button>

      @if (scope.isScoped()) {
        <button
          type="button"
          class="tenant-scope-clear"
          data-testid="tenant-scope-clear"
          [attr.aria-label]="'header.tenantScope.clear' | translate"
          (click)="select(null)"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      }
    </div>

    <mat-menu #menu="matMenu" class="menu-dropdown tenant-scope-menu" xPosition="before">
      <div class="menu-header d-flex align-items-center justify-content-space-between">
        <h5 class="m-0">{{ 'header.tenantScope.label' | translate }}</h5>
      </div>

      <!-- Clicks inside the search must not bubble to a menu item; letter and
           Home/End keys must not reach MatMenu's typeahead / focus manager. -->
      <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus --
           the wrapper is not interactive itself; the search input inside it owns
           focus and keyboard handling. The click guard only stops the event from
           reaching MatMenu. -->
      <div
        class="tenant-scope-menu__search"
        (click)="$event.stopPropagation()"
        (keydown)="onSearchKeydown($event)"
      >
        <i class="ri-search-line" aria-hidden="true"></i>
        <input
          #searchInput
          type="search"
          autocomplete="off"
          data-testid="tenant-scope-search"
          [value]="search()"
          [placeholder]="'header.tenantScope.search' | translate"
          [attr.aria-label]="'header.tenantScope.search' | translate"
          (input)="onSearchInput(searchInput.value)"
        />
      </div>

      <div class="menu-body tenant-scope-menu__body" [attr.aria-busy]="loading()">
        <button
          mat-menu-item
          type="button"
          role="menuitemradio"
          class="tenant-scope-menu__row"
          data-testid="tenant-scope-all"
          [attr.aria-checked]="!scope.isScoped()"
          [class.is-active]="!scope.isScoped()"
          (click)="select(null)"
        >
          <span class="tenant-scope-menu__avatar tenant-scope-menu__avatar--all" aria-hidden="true">
            <i class="ri-store-2-line"></i>
          </span>
          <span class="tenant-scope-menu__name">{{ 'header.tenantScope.all' | translate }}</span>
          <i class="ri-check-line tenant-scope-menu__check" aria-hidden="true"></i>
        </button>

        @if (loading()) {
          <p class="tenant-scope-menu__state" role="status">
            {{ 'header.tenantScope.loading' | translate }}
          </p>
        } @else if (errorMessage(); as message) {
          <div class="tenant-scope-menu__state tenant-scope-menu__state--error" role="alert">
            <span>{{ message | translate }}</span>
            <button type="button" class="tenant-scope-menu__retry" (click)="retry($event)">
              {{ 'actions.retry' | translate }}
            </button>
          </div>
        } @else if (options().length === 0) {
          <p class="tenant-scope-menu__state">{{ 'header.tenantScope.empty' | translate }}</p>
        }

        @for (option of options(); track option.id) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            class="tenant-scope-menu__row"
            [attr.data-testid]="'tenant-scope-option-' + option.id"
            [attr.aria-checked]="option.id === scope.tenantId()"
            [class.is-active]="option.id === scope.tenantId()"
            (click)="select(option)"
          >
            <span class="tenant-scope-menu__avatar" aria-hidden="true">
              @if (option.image_url) {
                <img [src]="option.image_url" alt="" />
              } @else {
                {{ initials(option.name) }}
              }
            </span>
            <span class="tenant-scope-menu__name"
              ><bdi>{{ option.name }}</bdi></span
            >
            <i class="ri-check-line tenant-scope-menu__check" aria-hidden="true"></i>
          </button>
        }
      </div>
    </mat-menu>
  `,
  styles: `
    /* Trigger: styles/_header.scss (.tenant-scope). Panel: styles/_overlays.scss
       (.tenant-scope-menu) — it renders in the CDK overlay, not in this host. */
    :host {
      display: block;
    }
  `,
})
export class TenantScopePickerComponent {
  readonly scope = inject(TenantScopeService);

  private readonly tenantsApi = inject(TenantsApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly open = signal(false);
  readonly search = signal('');
  readonly options = signal<readonly DropdownOption[]>([]);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly triggerAriaLabel = computed(() => {
    // Depend on the catalogue so the label re-resolves once translations load.
    this.i18n.catalogueVersion();
    const tenant = this.scope.tenant();
    return this.i18n.instant('header.tenantScope.aria', {
      tenant: tenant?.name ?? this.i18n.instant('header.tenantScope.all'),
    });
  });

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private request?: Subscription;
  /** The search the current `options` answer, so reopening does not refetch needlessly. */
  private loadedSearch: string | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearTimer();
      this.request?.unsubscribe();
    });
  }

  initials(name: string): string {
    return personInitials(name);
  }

  onOpened(): void {
    this.open.set(true);
    if (this.loadedSearch !== this.search() || this.errorMessage() !== null) {
      this.load(this.search());
    }

    // MatMenu moves focus to its first item as it opens; hand it to the search
    // box afterwards so typing is the first thing the picker offers.
    setTimeout(() => this.searchInput()?.nativeElement.focus(), 0);
  }

  onSearchInput(value: string): void {
    this.search.set(value);
    this.clearTimer();
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.load(value.trim());
    }, SEARCH_DEBOUNCE_MS);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    // Let MatMenu keep arrow navigation (out of the input into the rows),
    // Escape and Tab; everything else belongs to the text field.
    if (!['ArrowDown', 'ArrowUp', 'Escape', 'Tab'].includes(event.key)) {
      event.stopPropagation();
    }
  }

  retry(event: Event): void {
    event.stopPropagation();
    this.load(this.search().trim());
  }

  /** Selecting reloads the document — see `TenantScopeService.set`. */
  select(option: DropdownOption | null): void {
    this.scope.set(option);
  }

  private load(search: string): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.request = this.tenantsApi
      .listDropdown(search || undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.options.set(page?.items ?? []);
          this.loadedSearch = search;
          this.loading.set(false);
        },
        error: (error: ApiError) => {
          this.options.set([]);
          this.loadedSearch = null;
          this.errorMessage.set(error?.message || 'header.tenantScope.error');
          this.loading.set(false);
        },
      });
  }

  private clearTimer(): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  }
}
