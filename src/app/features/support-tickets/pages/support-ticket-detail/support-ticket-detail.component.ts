import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { personInitials } from '@shared/utils/person-initials';
import { normalizeBackendUtc } from '@shared/pipes/local-date-time.pipe';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SupportTicket, isSupportTicketUserCreator } from '@domain/models/support-ticket.model';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { morphActorKind } from '@shared/utils/morph-actor';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { SupportTicketModerationFormComponent } from '../../components/support-ticket-moderation-form/support-ticket-moderation-form.component';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import {
  supportTicketCreatorLabel,
  supportTicketPriorityLabels,
  supportTicketPriorityVariant,
  supportTicketStatusLabels,
  supportTicketStatusVariant,
  supportTicketTenantLabel,
} from '../../support-ticket-display.util';

/** The `app-actor-reference` input shape: id, optional display name and morph type. */
interface SupportTicketActorLike {
  id: number;
  name?: string | null;
  type?: string | null;
}

/**
 * One ticket: the customer's report, and the operator's single moderation form.
 *
 * `GET /support-tickets/{id}` returns the **same** Resource as a list row —
 * `showWith()` adds `messages` and `attachments`, but the Resource serializes
 * neither. The conversation presents only the existing description and response,
 * not a fabricated messages collection or attachment gallery.
 *
 * There is no tab strip for the same reason — a single lazy "Overview" tab
 * would be chrome around one panel. The page is a flat two-card layout.
 *
 * After a successful save the ticket is **refetched**. The mutation response
 * carries no `data`, and `reviewed_by`/`reviewed_at` are stamped server-side,
 * so they are invisible until that round trip (Constraint 1).
 */
@Component({
  selector: 'app-support-ticket-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    RelativeDateComponent,
    DetailSectionComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    TranslatePipe,
    ActorReferenceComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
    SupportTicketModerationFormComponent,
  ],
  templateUrl: './support-ticket-detail.component.html',
  styleUrl: './support-ticket-detail.component.scss',
})
export class SupportTicketDetailComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(SupportTicketsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly moderationForm = viewChild(SupportTicketModerationFormComponent);

  readonly permissions = SUPPORT_TICKET_PERMISSIONS;

  /** Set when the signed S3 link fails to load in the browser (Constraint 8). */
  readonly previewFailed = signal(false);

  private readonly detail = createDetailPage<SupportTicket>({
    route: this.route,
    fetch: (id) => {
      // The signed `image_url` expires, so it is never cached beyond the current
      // screen session — a refetch is what refreshes it.
      this.previewFailed.set(false);
      return this.api.show(id);
    },
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));
  readonly statusVariant = supportTicketStatusVariant;
  readonly priorityVariant = supportTicketPriorityVariant;

  readonly creatorInitials = computed(() => personInitials(this.creatorLabel()));
  readonly reviewerInitials = computed(() => personInitials(this.reviewerActor()?.name ?? ''));
  readonly conversation = computed(() => {
    const ticket = this.record();
    if (!ticket) return [];
    return [
      { kind: 'customer', text: ticket.description ?? '', at: ticket.created_at },
      ...(ticket.response
        ? [{ kind: 'response', text: ticket.response, at: ticket.reviewed_at }]
        : []),
    ].sort(
      (a, b) =>
        (a.at ? new Date(normalizeBackendUtc(a.at)).getTime() : 0) -
        (b.at ? new Date(normalizeBackendUtc(b.at)).getTime() : 0),
    );
  });
  formatPhone(phone: string): string {
    const digits = phone.replace(/[^0-9]/g, '');
    const egypt = /^20(\d{3})(\d{3})(\d{4})$/.exec(digits);
    return egypt ? `+20 ${egypt[1]} ${egypt[2]} ${egypt[3]}` : phone;
  }
  readonly title = computed(() => this.record()?.subject ?? '');
  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? `#${current.id}` : '';
  });

  /** Fallback text for a creator the payload omitted entirely. */
  readonly creatorLabel = translatedComputed(() =>
    supportTicketCreatorLabel(this.record()?.creator, this.i18n),
  );

  /**
   * The `User` branch of the creator union ships the customer's contact
   * details. Exactly two are surfaced, and only for that branch — a stub has
   * neither. Both are LTR-by-nature and forced so in the template.
   */
  readonly creatorContact = computed<{ email: string | null; phone: string | null } | null>(() => {
    const creator = this.record()?.creator;
    if (!isSupportTicketUserCreator(creator)) {
      return null;
    }
    return { email: creator.email ?? null, phone: creator.phone ?? null };
  });

  /**
   * The actor block for the shared `app-actor-reference` treatment. The
   * payload carries only `{id, type}` stubs — no display name — so the
   * translated actor kind leads and the muted `#id` follows; an unknown morph
   * degrades to the neutral "unknown account" label and never renders the
   * stored class name (Constraint 7).
   */
  readonly creatorActor = computed<SupportTicketActorLike | null>(() => {
    const creator = this.record()?.creator;
    if (!creator || creator.id === null) {
      return null;
    }
    if (isSupportTicketUserCreator(creator)) {
      return { id: creator.id, name: creator.name, type: 'user' };
    }
    const kind = morphActorKind(creator.type);
    return {
      id: creator.id,
      type: creator.type,
      name: kind
        ? this.i18n.instant(`supportTickets.actors.${kind}`)
        : this.i18n.instant('supportTickets.actors.unknown'),
    };
  });

  readonly assigneeActor = computed<SupportTicketActorLike | null>(() => {
    const assigned = this.record()?.assigned;
    if (!assigned || assigned.id === null || assigned.id === undefined) {
      return null;
    }
    const kind = morphActorKind(assigned.type);
    return {
      id: assigned.id,
      type: assigned.type,
      name: kind
        ? this.i18n.instant(`supportTickets.actors.${kind}`)
        : this.i18n.instant('supportTickets.actors.unknown'),
    };
  });

  /**
   * `reviewed_by` is always a platform admin (`belongsTo(Admin::class)`, no
   * morph) with `{id, name}` on the wire; the kind label covers a reviewer
   * whose name the payload omitted.
   */
  readonly reviewerActor = computed<SupportTicketActorLike | null>(() => {
    const reviewer = this.record()?.reviewed_by;
    if (!reviewer || reviewer.id === null) {
      return null;
    }
    return {
      id: reviewer.id,
      type: 'admin',
      name: reviewer.name || this.i18n.instant('supportTickets.actors.admin'),
    };
  });

  readonly tenantLabel = translatedComputed(() => {
    const current = this.record();
    return current
      ? supportTicketTenantLabel(current, this.i18n, (id) => this.tenantLookup.nameFor(id))
      : '';
  });

  /** `tenant_id` is nullable, so the tenant link exists only for a real owner. */
  readonly tenantId = computed(() => this.record()?.tenant_id ?? null);

  /** Delegated to the inline form — the guard is on this route, not an edit route. */
  hasUnsavedChanges(): boolean {
    return this.moderationForm()?.hasUnsavedChanges() ?? false;
  }

  /**
   * The only correct post-save action. Nothing is read from the mutation
   * response and no field is optimistically patched (Constraint 1).
   */
  onSaved(): void {
    this.reload();
  }

  backToList(): void {
    void this.router.navigate(['/support-tickets']);
  }

  onPreviewError(): void {
    this.previewFailed.set(true);
  }

  emptyValue(): string {
    return this.i18n.instant('supportTickets.emptyValue');
  }
}
