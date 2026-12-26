import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewEncapsulation,
  computed,
  input,
  output,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { SupportTicketVisibility } from '@domain/enums/support-ticket-visibility';
import {
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketMessage,
} from '@domain/models/support-ticket.model';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { normalizeBackendUtc } from '@shared/pipes/local-date-time.pipe';
import { SupportTicketAttachmentsComponent } from './support-ticket-attachments.component';

type TicketTimelineEntry =
  | { kind: 'message'; at: number; message: SupportTicketMessage }
  | { kind: 'legacy-reply'; at: number; template: TemplateRef<unknown> };

function ticketTimestamp(value: string | null): number {
  const timestamp = value ? new Date(normalizeBackendUtc(value)).getTime() : Number.NaN;
  return Number.isFinite(timestamp) ? timestamp : Number.MAX_SAFE_INTEGER;
}

@Component({
  selector: 'app-support-ticket-thread',
  imports: [
    ActorReferenceComponent,
    NgTemplateOutlet,
    RelativeDateComponent,
    SupportTicketAttachmentsComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The opening report and legacy reply are templates declared by the detail page.
  encapsulation: ViewEncapsulation.None,
  templateUrl: './support-ticket-thread.component.html',
  styleUrl: './support-ticket-thread.component.scss',
})
export class SupportTicketThreadComponent {
  readonly ticket = input.required<SupportTicket>();
  readonly openingEntries = input.required<TemplateRef<unknown>>();
  readonly legacyReply = input<TemplateRef<unknown> | null>(null);
  readonly locked = input.required<boolean>();
  readonly downloadRequested = output<SupportTicketAttachment>();
  readonly visibilities = SupportTicketVisibility;

  readonly timeline = computed(() => {
    const ticket = this.ticket();
    const messages = ticket.messages ?? [];
    const entries = messages.map<TicketTimelineEntry>((message) => ({
      kind: 'message',
      at: ticketTimestamp(message.created_at),
      message,
    }));
    const template = this.legacyReply();
    if (
      template &&
      ticket.response &&
      !messages.some(({ visibility }) => visibility === SupportTicketVisibility.PUBLIC)
    ) {
      entries.push({ kind: 'legacy-reply', at: ticketTimestamp(ticket.reviewed_at), template });
    }
    return entries.sort((left, right) => left.at - right.at);
  });
}
