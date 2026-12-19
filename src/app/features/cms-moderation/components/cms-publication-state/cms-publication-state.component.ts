import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { CmsRevisionState } from '@domain/models/cms.model';

@Component({
  selector: 'app-cms-publication-state',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (record().revision !== undefined && (!visible() || record().has_unpublished_changes)) {
      <span data-testid="cms-working-revision">
        {{ 'cms.publication.workingRevision' | translate: { revision: record().revision } }}
      </span>
    }
    @let publishedRevision = record().published_revision;
    @if (publishedRevision !== null && publishedRevision !== undefined) {
      <span data-testid="cms-published-revision">
        {{
          (visible() ? 'cms.publication.liveRevision' : 'cms.publication.previousRevision')
            | translate: { revision: publishedRevision }
        }}
      </span>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    span {
      font-size: var(--cj-text-sm);
    }
  `,
})
export class CmsPublicationStateComponent {
  readonly record = input.required<CmsRevisionState>();
  readonly visible = input.required<boolean>();
}
