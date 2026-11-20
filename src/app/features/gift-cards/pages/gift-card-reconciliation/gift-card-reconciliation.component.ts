import { ChangeDetectionStrategy, Component } from '@angular/core';
import { GiftCardOperationsDeskComponent } from '../gift-card-operations-desk/gift-card-operations-desk.component';

@Component({
  selector: 'app-gift-card-reconciliation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GiftCardOperationsDeskComponent],
  templateUrl: './gift-card-reconciliation.component.html',
})
export class GiftCardReconciliationComponent {}
