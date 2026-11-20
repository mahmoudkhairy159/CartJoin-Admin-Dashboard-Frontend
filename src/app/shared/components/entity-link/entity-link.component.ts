import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterEveryRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { ENTITY_DESTINATIONS, EntityType, entityCommands } from '@shared/utils/entity-destinations';

/** Tagus table/detail text link, preserving content when the target is unavailable. */
@Component({
  selector: 'app-entity-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.app-entity-link--on-primary]': "surface() === 'primary'",
    '[class.app-entity-link--unnamed]': 'isUnnamedReference()',
    '[class.app-entity-link--reference]': 'isReference()',
    '[class.app-entity-link--rich]': 'hasRichContent()',
  },
  imports: [RouterLink, NgTemplateOutlet, EntityLabelComponent, MatTooltipModule],
  template: `
    <ng-template #content><ng-content /></ng-template>
    <!-- The name+ID pattern: when a name is bound, the projected label is
         the shared app-entity-label treatment (readable name without internal ID metadata,
         muted-#id-only fallback). Bind "?? null" so a missing name still
         renders the fallback rather than falling through to ng-content. -->
    <ng-template #labelOrContent>
      @if (name() !== undefined) {
        <app-entity-label [name]="name()" [id]="id()" [reference]="isReference()" />
      } @else {
        <ng-container [ngTemplateOutlet]="content" />
      }
    </ng-template>
    @if (commands(); as target) {
      <!-- draggable=false: a 1px drag on the anchor starts a link-drag and
           swallows the click (the "Redemption history did nothing" bug). -->
      <a
        class="app-entity-link"
        [matTooltip]="tooltip()"
        [attr.title]="tooltip()"
        [routerLink]="target"
        draggable="false"
        (click)="$event.stopPropagation()"
        ><span #label class="app-entity-link__label" [attr.dir]="labelDir()"
          ><ng-container [ngTemplateOutlet]="labelOrContent" /></span
      ></a>
    } @else {
      <span #label class="app-entity-link__fallback" [attr.dir]="labelDir()"
        ><ng-container [ngTemplateOutlet]="labelOrContent"
      /></span>
    }
  `,
  styles: `
    :host {
      display: inline-block;
      min-width: 0;
      max-width: 100%;
      vertical-align: bottom;
      font-family: var(--fontFamily);
      font-variant-numeric: tabular-nums;
    }
    :host {
      --appLinkColor: var(--appHeadingColor);
      --appLinkHoverColor: var(--heraBlueColor);
    }
    :host(.app-entity-link--unnamed) {
      font-family: var(--appFontMono);
      --appLinkColor: var(--appMutedTextColor);
      .app-entity-link__fallback {
        color: var(--appLinkColor);
      }
    }
    :host(.app-entity-link--on-primary) {
      --appLinkColor: var(--appOnPrimaryColor);
      --appLinkHoverColor: var(--appOnPrimaryColor);
      --appFocusRingColor: var(--appOnPrimaryColor);
      --appTextColor: var(--appOnPrimaryColor);
      --appMutedTextColor: var(--appOnPrimaryColor);
    }
    .app-entity-link {
      --appEntityIdColor: var(--appMutedTextColor);
      display: inline-block;
      max-width: 100%;
      color: var(--appLinkColor);
      text-decoration: none;
      text-decoration-thickness: 1px;
      text-underline-offset: 3px;
      border-radius: var(--appRadiusBadge);
      vertical-align: bottom;
      transition: color var(--app-motion-duration) var(--app-motion-ease);
    }
    .app-entity-link:hover,
    .app-entity-link:focus-visible {
      color: var(--appLinkHoverColor);
      text-decoration: underline;
    }
    .app-entity-link:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: 2px;
    }
    .app-entity-link__label {
      display: block;
      max-inline-size: 100%;
      overflow-wrap: break-word;
      unicode-bidi: isolate;
    }
    .app-entity-link__fallback {
      --appEntityIdColor: var(--appMutedTextColor);
      color: var(--appTextColor);
      overflow-wrap: break-word;
      unicode-bidi: isolate;
    }
    /* Rich rows fill the cell so every row shares one inline-start edge. */
    :host(.app-entity-link--rich) {
      display: block;
    }
    :host(.app-entity-link--rich) .app-entity-link {
      display: block;
    }
    :host(.app-entity-link--reference) {
      font-family: var(--appFontMono);
      .app-entity-link__label,
      .app-entity-link__fallback {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .app-entity-link {
        transition: none;
      }
    }
  `,
})
export class EntityLinkComponent {
  private readonly label = viewChild<ElementRef<HTMLElement>>('label');
  private readonly projectedText = signal('');
  /** Projected markup beyond plain text/bdi (avatars, media cells, chips…). */
  readonly hasRichContent = signal<boolean | null>(null);

  /**
   * `dir="auto"` only ever wraps a plain text label. Rich projected content
   * (e.g. an avatar + name row) must inherit the document direction: a Latin
   * first strong character would otherwise flip the whole row to LTR in
   * Arabic and move the avatar after the name. Names keep their own
   * `<bdi dir="auto">` isolation inside that content.
   */
  readonly labelDir = computed(() =>
    this.name() !== undefined || this.hasRichContent() === false ? 'auto' : null,
  );
  readonly isReference = computed(() =>
    ['order', 'invoice', 'payment', 'refund', 'order-return'].includes(this.type()),
  );
  readonly isUnnamedReference = computed(() => {
    const name = this.name();
    return name === undefined
      ? /^#\d+$/.test(this.projectedText())
      : !name?.trim() || /^#\d+$/.test(name.trim());
  });

  /**
   * Bound names derive the tooltip from inputs, so it follows name/id changes
   * synchronously. Only projected content falls back to the rendered text.
   */
  readonly tooltip = computed(() => {
    const name = this.name();
    if (name === undefined) return this.projectedText();
    const id = this.id();
    return [name?.trim() === `#${id}` ? null : name, id != null ? `#${id}` : '']
      .filter(Boolean)
      .join(' ');
  });

  constructor() {
    // Projected labels can be translated components: read their rendered text
    // after Angular finishes the view, never while checking template bindings.
    afterEveryRender(() => {
      const label = this.label()?.nativeElement;
      this.projectedText.set(label?.textContent?.trim() ?? '');
      this.hasRichContent.set(label ? this.name() === undefined && hasRichChildren(label) : null);
    });
  }

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  /** Filled primary surfaces opt in; neutral and soft-tinted surfaces use the theme pair. */
  readonly surface = input<'default' | 'primary'>('default');
  readonly type = input.required<EntityType>();
  readonly id = input<number | null | undefined>(null);
  /**
   * Readable display name for the shared name+ID treatment. `undefined`
   * (unbound) keeps the projected content; `null` (bound but unknown)
   * renders the muted `#id` fallback — callers pass `?? null`.
   */
  readonly name = input<string | null | undefined>(undefined);
  readonly commands = computed(() =>
    this.permissions.has(this.session.admin()?.role, ENTITY_DESTINATIONS[this.type()].permission)
      ? entityCommands(this.type(), this.id())
      : null,
  );
}

/** Text-only labels are bare text or bidi wrappers; anything else is rich content. */
const TEXT_ONLY_TAGS = new Set(['BDI', 'BDO', 'SPAN', 'APP-ENTITY-LABEL']);

function hasRichChildren(label: HTMLElement): boolean {
  return Array.from(label.querySelectorAll('*')).some(
    (element) => !TEXT_ONLY_TAGS.has(element.tagName),
  );
}
