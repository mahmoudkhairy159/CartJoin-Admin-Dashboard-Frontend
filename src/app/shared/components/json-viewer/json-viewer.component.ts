import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Collapsible read-only viewer for the untyped JSON blobs the finance surface
 * returns — commission `resolution_trace` / `base_components` / `metadata`,
 * loyalty risk-alert `evidence`, wallet reconciliation-case payloads.
 *
 * Deliberately schema-free: those payloads are free-form and, on the raw-model
 * endpoints, coupled to the database rather than to a Resource, so the only
 * safe rendering is a generic one that tolerates any key set (loyalty.md
 * Constraint 8). Scalars at the top level render as labelled rows; anything
 * deeper falls back to pretty-printed JSON.
 *
 * `labels` maps a backend snake_case key to translated copy where the feature
 * knows the key; unknown keys render humanized rather than raw, and never throw.
 *
 * Visual contract (design-audit/DESIGN_SPEC.md): the header is a full-width
 * toggle — icon chip, semibold title, count pill, caret on the far edge — and
 * the payload opens on an inset muted surface, so nested data reads as data.
 */
export interface JsonViewerRow {
  key: string;
  label: string;
  value: string;
}

@Component({
  selector: 'app-json-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <section class="app-json-viewer">
      <button
        type="button"
        class="app-json-viewer__toggle"
        [attr.aria-expanded]="expanded()"
        [attr.aria-controls]="panelId"
        (click)="toggle()"
      >
        <span class="app-json-viewer__chip" aria-hidden="true">
          <i [class]="icon()"></i>
        </span>
        <span class="app-json-viewer__title">{{ title() }}</span>
        <span class="app-json-viewer__count">{{ rows().length }}</span>
        <i
          class="ri-arrow-right-s-line app-json-viewer__caret"
          [class.is-open]="expanded()"
          aria-hidden="true"
        ></i>
      </button>

      @if (expanded()) {
        <div [id]="panelId" class="app-json-viewer__panel">
          @if (rows().length > 0) {
            <dl class="app-json-viewer__rows">
              @for (row of rows(); track row.key) {
                <div class="app-json-viewer__row">
                  <dt>{{ row.label }}</dt>
                  <dd>
                    <bdi dir="auto">{{ row.value }}</bdi>
                  </dd>
                </div>
              }
            </dl>
          } @else if (raw()) {
            <pre class="app-json-viewer__raw" dir="ltr">{{ raw() }}</pre>
          } @else {
            <p class="app-json-viewer__empty mb-0">{{ 'table.empty' | translate }}</p>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .app-json-viewer {
      display: grid;
      gap: 10px;
    }

    /* Full-width header row: icon chip, title, count pill, far-edge caret. */
    .app-json-viewer__toggle {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 44px;
      margin: 0;
      padding: 8px 12px;
      border: 1px solid var(--appBorderColor);
      border-radius: 10px;
      background: var(--appElevatedSurfaceColor);
      color: var(--appHeadingColor);
      text-align: start;
      cursor: pointer;
      transition:
        background-color var(--app-motion-duration, 200ms) var(--app-motion-ease, ease),
        border-color var(--app-motion-duration, 200ms) var(--app-motion-ease, ease);

      &:hover {
        background: var(--appMutedSurfaceColor);
        border-color: color-mix(in srgb, var(--heraBlueColor) 35%, var(--appBorderColor));
      }

      &:focus-visible {
        outline: 2px solid var(--heraBlueColor);
        outline-offset: 2px;
      }
    }

    .app-json-viewer__chip {
      display: grid;
      width: 32px;
      height: 32px;
      flex: 0 0 auto;
      place-items: center;
      color: var(--heraBlueColor);
      background: var(--appNeutralSoftColor);
      border-radius: 8px;
      font-size: 17px;
    }

    .app-json-viewer__title {
      font-weight: 600;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .app-json-viewer__count {
      flex: 0 0 auto;
      padding: 1px 9px;
      border-radius: 30px;
      background: color-mix(in srgb, var(--heraBlueColor) 10%, transparent);
      color: var(--heraBlueColor);
      font-size: 12px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .app-json-viewer__caret {
      margin-inline-start: auto;
      flex: 0 0 auto;
      font-size: 20px;
      color: var(--paragraphColor);
      transition: transform 0.18s var(--app-motion-ease, ease);
    }

    /* Logical rotation: the caret opens toward the reading direction. */
    .app-json-viewer__caret.is-open {
      transform: rotate(90deg);
    }

    :host-context([dir='rtl']) .app-json-viewer__caret {
      transform: rotate(180deg);
    }

    :host-context([dir='rtl']) .app-json-viewer__caret.is-open {
      transform: rotate(90deg);
    }

    @media (prefers-reduced-motion: reduce) {
      .app-json-viewer__caret,
      .app-json-viewer__toggle {
        transition: none;
      }
    }

    /* Payload surface: inset muted card so nested data reads as data. */
    .app-json-viewer__panel {
      padding: 14px 16px;
      border: 1px solid var(--appBorderColor);
      border-radius: 10px;
      background: var(--appMutedSurfaceColor);
    }

    .app-json-viewer__rows {
      display: grid;
      gap: 8px;
      margin: 0;
    }

    .app-json-viewer__row {
      display: grid;
      grid-template-columns: minmax(120px, 38%) 1fr;
      gap: 4px 16px;
      align-items: baseline;
      padding-block: 6px;
      border-bottom: 1px dashed var(--appBorderColor);

      &:last-child {
        border-bottom: 0;
        padding-block-end: 0;
      }

      dt {
        color: var(--paragraphColor);
        font-size: 12.5px;
        font-weight: 600;
        overflow-wrap: anywhere;
      }

      dd {
        margin: 0;
        color: var(--appHeadingColor);
        overflow-wrap: anywhere;
      }
    }

    .app-json-viewer__raw {
      margin: 0;
      max-height: 320px;
      overflow: auto;
      padding: 12px;
      border-radius: 8px;
      background-color: var(--appElevatedSurfaceColor);
      border: 1px solid var(--appBorderColor);
      color: var(--appHeadingColor);
      font-family: var(--fontFamilyMono, monospace);
      font-size: 12px;
      line-height: 1.6;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .app-json-viewer__empty {
      color: var(--paragraphColor);
    }
  `,
})
export class JsonViewerComponent {
  readonly title = input.required<string>();
  readonly data = input<unknown>(null);
  /** Backend key → translated label, for the keys the feature recognises. */
  readonly labels = input<Readonly<Record<string, string>>>({});
  readonly initiallyExpanded = input(false);
  /** Remix-icon class for the header chip; defaults to a JSON glyph. */
  readonly icon = input('ri-braces-line');

  readonly panelId = `app-json-viewer-${Math.random().toString(36).slice(2, 9)}`;

  private readonly manuallyExpanded = signal<boolean | null>(null);
  readonly expanded = computed(() => this.manuallyExpanded() ?? this.initiallyExpanded());

  /** Top-level scalar entries only; anything nested is left to `raw()`. */
  readonly rows = computed<readonly JsonViewerRow[]>(() => {
    const data = this.data();
    if (!isPlainObject(data)) {
      return [];
    }

    const labels = this.labels();
    return Object.entries(data)
      .filter(([, value]) => isScalar(value))
      .map(([key, value]) => ({
        key,
        label: labels[key] ?? humanize(key),
        value: value === null ? '—' : String(value),
      }));
  });

  /** Pretty-printed fallback for arrays, nested objects and non-objects. */
  readonly raw = computed<string | null>(() => {
    const data = this.data();
    if (data === null || data === undefined) {
      return null;
    }

    try {
      return JSON.stringify(data, null, 2);
    } catch {
      // Circular or otherwise unserializable payloads must not break the page.
      return null;
    }
  });

  toggle(): void {
    this.manuallyExpanded.set(!this.expanded());
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isScalar(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function humanize(key: string): string {
  return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}
