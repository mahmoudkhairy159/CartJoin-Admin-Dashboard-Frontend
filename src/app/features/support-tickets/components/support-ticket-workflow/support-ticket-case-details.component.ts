import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { SupportTicketTopic } from '@domain/enums/support-ticket-topic';
import type { SupportTicket, SupportTicketAttachment } from '@domain/models/support-ticket.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
import { CopyButtonComponent } from '@shared/components/copy-button/copy-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { supportTicketTopicLabel } from '../../support-ticket-display.util';
import { SupportTicketAttachmentsComponent } from './support-ticket-attachments.component';

@Component({
  selector: 'app-support-ticket-case-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    ActorReferenceComponent,
    CopyButtonComponent,
    EntityCardComponent,
    EntityLinkComponent,
    NgTemplateOutlet,
    RelativeDateComponent,
    SupportTicketAttachmentsComponent,
    TranslatePipe,
  ],
  templateUrl: './support-ticket-case-details.component.html',
  styleUrl: './support-ticket-case-details.component.scss',
})
export class SupportTicketCaseDetailsComponent {
  private readonly i18n = inject(I18nService);
  readonly ticket = input.required<SupportTicket>();
  readonly locked = input.required<boolean>();
  readonly caseAssignee = input<TemplateRef<unknown> | null>(null);
  readonly caseReviewed = input<TemplateRef<unknown> | null>(null);
  readonly downloadRequested = output<SupportTicketAttachment>();
  readonly legacyDownloadRequested = output<void>();

  topicLabel(topic: SupportTicketTopic): string {
    return supportTicketTopicLabel(topic, this.i18n);
  }
}
