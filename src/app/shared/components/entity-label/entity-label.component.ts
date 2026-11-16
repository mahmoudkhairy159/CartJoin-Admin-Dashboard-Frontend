import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Readable names suppress internal ID metadata; missing names use a quiet #id fallback.
 * Reference text can opt into the shared single-line mono treatment.
 */
@Component({
  selector: 'app-entity-label',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (displayName(); as label) {
      <span class="app-entity-label">
        <bdi dir="auto" [attr.title]="label" [class.app-entity-label__reference]="reference()">{{
          label
        }}</bdi>
      </span>
    } @else if (hasId()) {
      <bdi dir="ltr" class="app-entity-label__id">#{{ id() }}</bdi>
    }
  `,
  styles: `
    :host {
      display: inline-block;
      font-family: var(--fontFamily);
      font-variant-numeric: tabular-nums;
    }

    /* The muted fallback reference tone — themed for light
       and dark in styles/_tokens.scss, never hardcoded per screen. */
    .app-entity-label__id {
      font-family: var(--appFontMono);
      color: var(--appEntityIdColor, var(--appMutedTextColor));
      font-size: max(12px, 0.86em);
    }

    .app-entity-label__reference {
      display: block;
      max-inline-size: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--appFontMono);
    }
    :host,
    .app-entity-label {
      min-inline-size: 0;
      max-inline-size: 100%;
    }
    bdi {
      unicode-bidi: isolate;
    }
  `,
})
export class EntityLabelComponent {
  readonly reference = input(false);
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
