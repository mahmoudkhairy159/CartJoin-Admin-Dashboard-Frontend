import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  ViewEncapsulation,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize, map, of } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketTopic } from '@domain/enums/support-ticket-topic';
import { SupportTicketVisibility } from '@domain/enums/support-ticket-visibility';
import {
  SupportTicketPriority,
  SupportTicketPriorityValues,
} from '@domain/enums/support-ticket-priority';
import {
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketMessage,
} from '@domain/models/support-ticket.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
import { CopyButtonComponent } from '@shared/components/copy-button/copy-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { FileDropzoneComponent } from '@shared/components/file-dropzone/file-dropzone.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { normalizeBackendUtc } from '@shared/pipes/local-date-time.pipe';
import { downloadBlob } from '@shared/utils/download-blob';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import {
  supportTicketPriorityLabels,
  supportTicketStatusLabels,
  supportTicketTopicLabel,
} from '../../support-ticket-display.util';

type AssigneeType = 'admin' | 'tenant_admin';
type TicketTimelineEntry =
  | { kind: 'message'; at: number; message: SupportTicketMessage }
  | { kind: 'legacy-reply'; at: number; template: TemplateRef<unknown> };

const ATTACHMENT_LIMIT = 5;
const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
const ATTACHMENT_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];

function ticketTimestamp(value: string | null): number {
  const timestamp = value ? new Date(normalizeBackendUtc(value)).getTime() : Number.NaN;
  return Number.isFinite(timestamp) ? timestamp : Number.MAX_SAFE_INTEGER;
}

function hasAttachmentExtension(file: File): boolean {
  const name = file.name.toLowerCase();
  return ATTACHMENT_EXTENSIONS.some((extension) => name.endsWith(extension));
}

@Component({
  selector: 'app-support-ticket-workflow',
  imports: [
    ActionButtonComponent,
    ActorReferenceComponent,
    CopyButtonComponent,
    EntityCardComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    FileDropzoneComponent,
    FormsModule,
    HasPermissionDirective,
    NgTemplateOutlet,
    RelativeDateComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The opening report shares the thread layout with rows stamped by this component.
  encapsulation: ViewEncapsulation.None,
  templateUrl: './support-ticket-workflow.component.html',
  styleUrl: './support-ticket-workflow.component.scss',
})
export class SupportTicketWorkflowComponent {
  private readonly api = inject(SupportTicketsApiService);
  private readonly admins = inject(AdminsApiService);
  private readonly staff = inject(TenantAdminsApiService);
  readonly tenantSource = tenantPicker(inject(TenantsApiService));
  readonly routingTenant = signal<number | null>(null);
  readonly routingReason = signal('');
  private readonly session = inject(SessionStore);
  private readonly doc = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  readonly ticket = input.required<SupportTicket>();
  readonly openingEntries = input.required<TemplateRef<unknown>>();
  readonly legacyReply = input<TemplateRef<unknown> | null>(null);
  readonly caseAssignee = input<TemplateRef<unknown> | null>(null);
  readonly caseReviewed = input<TemplateRef<unknown> | null>(null);
  readonly customerDetails = input<TemplateRef<unknown> | null>(null);
  readonly refreshing = input(false);
  readonly changed = output<void>();
  readonly permissions = SUPPORT_TICKET_PERMISSIONS;
  readonly busy = signal(false);
  readonly locked = computed(() => this.busy() || this.refreshing());
  readonly failed = signal<string | null>(null);
  readonly draft = signal('');
  readonly visibilities = SupportTicketVisibility;
  readonly visibility = signal<SupportTicketVisibility>(SupportTicketVisibility.PUBLIC);
  readonly files = signal<readonly File[]>([]);
  readonly attachmentAccept = ATTACHMENT_EXTENSIONS.join(',');
  readonly attachmentError = signal<string | null>(null);
  readonly destination = signal<SupportTicketStatus | null>(null);
  readonly reason = signal('');
  readonly escalationReason = signal('');
  readonly priority = signal<SupportTicketPriority | null>(null);
  readonly assigneeType = signal<AssigneeType>('admin');
  readonly assigneeId = signal<number | null>(null);
  readonly selfId = computed(() => this.session.admin()?.id ?? null);
  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));
  readonly priorities = SupportTicketPriorityValues;
  readonly destinations = computed(() => this.ticket().allowed_statuses ?? []);
  readonly terminal = computed(
    () =>
      this.ticket().status === SupportTicketStatus.CLOSED ||
      this.ticket().status === SupportTicketStatus.REJECTED,
  );
  readonly isOpen = computed(() => {
    const status = this.ticket().status;
    return (
      status === SupportTicketStatus.SUBMITTED ||
      status === SupportTicketStatus.REVIEWING ||
      status === SupportTicketStatus.WAITING_ON_CUSTOMER
    );
  });
  readonly composeVisibility = computed(() =>
    this.isOpen() ? this.visibility() : SupportTicketVisibility.INTERNAL,
  );
  readonly composingNote = computed(
    () => this.composeVisibility() === SupportTicketVisibility.INTERNAL,
  );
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
  readonly assigneeSource: EntitySelectSource = ({ search, per_page, page }) => {
    const query = { search, per_page, page, isActive: 1 as const, blocked: 0 as const };
    if (this.assigneeType() === 'admin') {
      return this.admins.list(query).pipe(map((result) => this.options(result)));
    }
    const tenant = this.ticket().tenant_id;
    return tenant === null
      ? of(undefined)
      : this.staff.listByTenant(tenant, query).pipe(map((result) => this.options(result)));
  };

  private options<T extends { items: { id: number; name: string }[] }>(page: T | undefined) {
    return page && { ...page, items: page.items.map(({ id, name }) => ({ id, name })) };
  }

  hasUnsavedChanges(): boolean {
    return !!(
      this.draft().trim() ||
      this.files().length ||
      this.reason().trim() ||
      this.escalationReason().trim() ||
      this.routingReason().trim()
    );
  }

  topicLabel(topic: SupportTicketTopic): string {
    return supportTicketTopicLabel(topic, this.i18n);
  }

  attach(files: readonly File[]): void {
    if (this.locked() || files.length === 0) return;
    if (this.files().length + files.length > ATTACHMENT_LIMIT) {
      this.attachmentError.set('supportTickets.workflow.fileCountInvalid');
      return;
    }
    if (files.some((file) => file.size > ATTACHMENT_MAX_BYTES)) {
      this.attachmentError.set('supportTickets.workflow.fileSizeInvalid');
      return;
    }
    if (files.some((file) => !hasAttachmentExtension(file))) {
      this.attachmentError.set('supportTickets.workflow.fileTypeInvalid');
      return;
    }
    this.attachmentError.set(null);
    this.files.update((current) => [...current, ...files]);
  }

  removeFile(index: number): void {
    if (this.locked()) return;
    this.files.update((files) => files.filter((_, position) => position !== index));
    this.attachmentError.set(null);
  }

  reply(): void {
    const body = this.draft().trim();
    if (!body) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.reply(id, body, this.composeVisibility(), this.files(), version), () => {
      this.draft.set('');
      this.files.set([]);
      this.attachmentError.set(null);
    });
  }

  transition(): void {
    const status = this.destination();
    if (status === null || !this.destinations().includes(status)) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.transition(id, status, this.reason().trim(), version), () => {
      this.destination.set(null);
      this.reason.set('');
    });
  }

  assign(assigneeId: number | null, type = this.assigneeType()): void {
    const { id, version } = this.ticket();
    this.mutate(this.api.assign(id, assigneeId, type, version), () => this.assigneeId.set(null));
  }

  changePriority(): void {
    const priority = this.priority();
    if (priority === null) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.changePriority(id, priority, version), () => this.priority.set(null));
  }

  escalate(): void {
    const reason = this.escalationReason().trim();
    if (!reason) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.escalate(id, reason, version), () => this.escalationReason.set(''));
  }

  download(attachment: SupportTicketAttachment): void {
    this.run(this.api.downloadAttachment(this.ticket().id, attachment.id), (file) =>
      downloadBlob(file, attachment.file_name, this.doc),
    );
  }

  downloadLegacyImage(): void {
    const { id } = this.ticket();
    this.run(this.api.downloadLegacyImage(id), (file) =>
      downloadBlob(file, `ticket-${id}-image`, this.doc),
    );
  }

  routeToTenant(): void {
    const tenant = this.routingTenant();
    const reason = this.routingReason().trim();
    const { id, version, tenant_id } = this.ticket();
    if (tenant === null || !reason || tenant_id !== null) return;
    this.mutate(this.api.routeToTenant(id, tenant, reason, version), () => {
      this.routingTenant.set(null);
      this.routingReason.set('');
    });
  }

  private mutate(request: Observable<unknown>, finish: () => void): void {
    this.run(request, () => {
      finish();
      this.toast.success('supportTickets.workflow.saved');
      this.changed.emit();
    });
  }

  private run<T>(request: Observable<T>, next: (result: T) => void): void {
    if (this.locked()) return;
    this.busy.set(true);
    this.failed.set(null);
    request
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next,
        error: (error: { statusCode?: number; status?: number; message?: string }) => {
          if (error.statusCode === 409 || error.status === 409) {
            this.failed.set('supportTickets.workflow.conflict');
            this.changed.emit();
          } else {
            this.failed.set(error.message || 'supportTickets.workflow.failed');
          }
        },
      });
  }
}
