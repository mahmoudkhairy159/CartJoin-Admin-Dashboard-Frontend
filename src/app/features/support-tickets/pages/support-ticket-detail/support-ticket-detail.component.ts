import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { SupportTicket, isSupportTicketUserCreator } from '@domain/models/support-ticket.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { EntityType } from '@shared/utils/entity-destinations';
import { morphActorKind } from '@shared/utils/morph-actor';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { SupportTicketModerationFormComponent } from '../../components/support-ticket-moderation-form/support-ticket-moderation-form.component';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import {
  supportTicketAssigneeLabel,
  supportTicketCreatorId,
  supportTicketCreatorKind,
  supportTicketCreatorLabel,
  supportTicketPriorityLabels,
  supportTicketPriorityVariant,
  supportTicketStatusLabels,
  supportTicketStatusVariant,
  supportTicketTenantLabel,
} from '../../support-ticket-display.util';

/**
 * One ticket: the customer's report, and the operator's single moderation form.
 *
 * `GET /support-tickets/{id}` returns the **same** Resource as a list row —
 * `showWith()` adds `messages` and `attachments`, but the Resource serializes
 * neither (Constraints 4 and 6). So this page is a list row plus a form, and
 * there is deliberately **no message thread, no reply composer, no attachment
 * gallery and no "N messages" badge**: none of it is on the contract.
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
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    LocalDateTimePipe,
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

  private readonly reloadRequest = new Subject<void>();
  private readonly moderationForm = viewChild(SupportTicketModerationFormComponent);

  readonly permissions = SUPPORT_TICKET_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<SupportTicket | null>(null);
  /** Set when the signed S3 link fails to load in the browser (Constraint 8). */
  readonly previewFailed = signal(false);

  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));
  readonly statusVariant = supportTicketStatusVariant;
  readonly priorityVariant = supportTicketPriorityVariant;

  readonly title = computed(() => this.record()?.subject ?? '');
  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? `#${current.id}` : '';
  });

  /**
   * The creator's detail destination, or `null`. Every actor kind here has an
   * implemented, permission-guarded route; an unrecognised morph degrades to
   * plain text rather than a guessed link.
   */
  readonly creatorEntityType = computed<EntityType | null>(() =>
    supportTicketCreatorKind(this.record()?.creator),
  );
  readonly creatorId = computed(() => supportTicketCreatorId(this.record()?.creator));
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

  readonly assigneeLabel = translatedComputed(() => {
    const current = this.record();
    return current
      ? supportTicketAssigneeLabel(current, this.i18n)
      : this.i18n.instant('supportTickets.assignee.unassigned');
  });

  readonly assigneeEntityType = computed<EntityType | null>(() =>
    morphActorKind(this.record()?.assigned?.type),
  );

  readonly tenantLabel = translatedComputed(() => {
    const current = this.record();
    return current
      ? supportTicketTenantLabel(current, this.i18n, (id) => this.tenantLookup.nameFor(id))
      : '';
  });

  /** `tenant_id` is nullable, so the tenant link exists only for a real owner. */
  readonly tenantId = computed(() => this.record()?.tenant_id ?? null);

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  /** Delegated to the inline form — the guard is on this route, not an edit route. */
  hasUnsavedChanges(): boolean {
    return this.moderationForm()?.hasUnsavedChanges() ?? false;
  }

  reload(): void {
    this.reloadRequest.next();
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

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    // The signed `image_url` expires, so it is never cached beyond the current
    // screen session — a refetch is what refreshes it.
    this.previewFailed.set(false);

    return this.api.show(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          this.refreshing.set(false);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
        this.refreshing.set(false);
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        // 404 is the contract for an unknown id (`handleNotFoundException()`).
        // A 500 here is the documented corrupt-`assigned_type` failure — the
        // relation cannot be resolved — which is a real error, not a
        // missing record, so it keeps the retryable error state.
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        if (!isRefresh) {
          this.status.set('error');
        }
        return of(undefined);
      }),
    );
  }
}
