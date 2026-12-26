import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { SupportTicketAttachment } from '@domain/models/support-ticket.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';

@Component({
  selector: 'app-support-ticket-attachments',
  imports: [ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ticket-attachments' },
  template: `
    <ng-content />
    @for (file of attachments(); track file.id) {
      <app-action-button
        icon="ri-download-2-line"
        [disabled]="locked()"
        (clicked)="downloadRequested.emit(file)"
      >
        <bdi class="ticket-file-name" dir="auto">{{ file.file_name }}</bdi>
      </app-action-button>
    }
  `,
})
export class SupportTicketAttachmentsComponent {
  readonly attachments = input.required<readonly SupportTicketAttachment[]>();
  readonly locked = input.required<boolean>();
  readonly downloadRequested = output<SupportTicketAttachment>();
}
