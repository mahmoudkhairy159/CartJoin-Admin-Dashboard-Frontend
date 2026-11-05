import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { TenantOwner } from '@domain/models/tenant-admin.model';
import { CardListComponent } from '@shared/components/card-list/card-list.component';
import { CardListItemDirective } from '@shared/components/card-list/card-list-item.directive';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';

/**
 * Read-only owner roster for the tenant overview, rendered on the shared
 * `app-card-list` roster chrome (grid, card surface, empty state are the
 * primitive's — no hint, by design).
 *
 * The previous definition-list put the name in the `dt` column and the email in
 * the `dd`, which read as a label/value pair rather than as one person. Each
 * owner is now an avatar row, and the account states the platform actually
 * returns (`blocked`, `is_active`) surface as chips — an owner who cannot sign
 * in is the thing worth noticing here.
 */
@Component({
  selector: 'app-tenant-owners-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardListComponent,
    CardListItemDirective,
    EntityLinkComponent,
    StatusChipComponent,
    TranslatePipe,
    UserInfoComponent,
  ],
  templateUrl: './tenant-owners-summary.component.html',
  styleUrl: './tenant-owners-summary.component.scss',
})
export class TenantOwnersSummaryComponent {
  readonly owners = input<readonly TenantOwner[]>([]);
}
