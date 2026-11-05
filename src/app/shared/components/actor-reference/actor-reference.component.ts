import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { resolveActorEntityType } from '@shared/utils/actor-label';
import type { EntityType } from '@shared/utils/entity-destinations';

/**
 * A polymorphic actor reference (`created_by`, `updated_by`, `approved_by`,
 * `changed_by`) rendered with the shared name+ID treatment: the actor's name
 * as the primary text, the numeric id as a muted secondary reference, linked
 * to the actor's own detail route when its morph type resolves to one of the
 * four independently guarded actor destinations (admin, tenant-admin,
 * vendor-admin, user) and left as plain text otherwise.
 *
 * The raw morph `type` string is never rendered — a module that skipped
 * `enforceMorphMap` puts the PHP FQCN on the wire, and that must not leak
 * into the UI (`@shared/utils/actor-label` handles the reduction).
 */
@Component({
  selector: 'app-actor-reference',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntityLabelComponent, EntityLinkComponent],
  template: `
    @if (actor(); as a) {
      @if (destinationType(); as type) {
        <app-entity-link [type]="type" [id]="a.id" [name]="a.name ?? null" />
      } @else {
        <app-entity-label [name]="a.name ?? null" [id]="a.id" />
      }
    } @else if (emptyLabel(); as label) {
      <span>{{ label }}</span>
    }
  `,
})
export class ActorReferenceComponent {
  /** `{id, name?, type?}` — exactly the polymorphic-actor resource shape. */
  readonly actor = input<{ id: number; name?: string | null; type?: string | null } | null>(null);
  /** Translated fallback for an absent actor; nothing renders without it. */
  readonly emptyLabel = input<string | null>(null);

  readonly destinationType = computed<EntityType | null>(() =>
    resolveActorEntityType(this.actor()?.type),
  );
}
