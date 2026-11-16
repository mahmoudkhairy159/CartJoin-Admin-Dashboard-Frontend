import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * The app's single name+ID treatment: a readable name as the primary text
 * with the numeric `#id` kept as a muted secondary reference — `Acme Corp ·
 * #42`. When no name is available it degrades to the muted `#id` alone, the
 * documented fallback for payloads that genuinely carry no display name.
 *
 * Presentational only — no anchor and no permission logic. Wrap it in
 * `app-entity-link` (or reach it through a data-table `reference` column)
 * to make it a link; `app-entity-link` renders this component itself when
 * given its `name` input, so the two-tone styling is defined exactly here.
 */
@Component({
  selector: 'app-entity-label',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (displayName(); as label) {
      <span class="app-entity-label">
        <bdi dir="auto">{{ label }}</bdi>
        @if (hasId()) {
          <span class="app-entity-label__id">
            ·&nbsp;<bdi dir="ltr">#{{ id() }}</bdi></span
          >
        }
      </span>
    } @else if (hasId()) {
      <bdi dir="ltr" class="app-entity-label__id">#{{ id() }}</bdi>
    }
  `,
  styles: `
    :host {
      display: inline;
      font-family: var(--fontFamily);
      font-variant-numeric: tabular-nums;
    }

    /* The muted reference tone every name+ID pair shares — themed for light
       and dark in styles/_tokens.scss, never hardcoded per screen. */
    .app-entity-label__id {
      font-family: var(--appFontMono);
      color: var(--appEntityIdColor, var(--appMutedTextColor));
      font-size: max(12px, 0.86em);
    }

    bdi {
      unicode-bidi: isolate;
    }
  `,
})
export class EntityLabelComponent {
  readonly name = input<string | null | undefined>(null);
  readonly id = input<number | null | undefined>(null);

  readonly displayName = computed(() => {
    const name = this.name()?.trim();
    return name && name !== `#${this.id()}` ? name : null;
  });

  /** Only a safe, positive id may render as `#id`. */
  readonly hasId = computed(() => {
    const id = this.id();
    return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
  });
}
