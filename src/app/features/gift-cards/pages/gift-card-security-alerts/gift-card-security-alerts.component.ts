import { ChangeDetectionStrategy, Component } from '@angular/core';
import { GiftCardOperationsDeskComponent } from '../gift-card-operations-desk/gift-card-operations-desk.component';

@Component({
  selector: 'app-gift-card-security-alerts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GiftCardOperationsDeskComponent],
  templateUrl: './gift-card-security-alerts.component.html',
})
export class GiftCardSecurityAlertsComponent {}
