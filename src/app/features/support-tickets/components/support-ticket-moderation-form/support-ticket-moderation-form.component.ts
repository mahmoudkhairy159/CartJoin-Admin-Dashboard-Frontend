import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, map } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { VendorAdminsApiService } from '@features/vendor-admins/services/vendor-admins-api.service';
import {
  EntitySelectQuery,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import {
  MorphActorSelectComponent,
  MorphActorSelectOption,
} from '@shared/components/morph-actor-select/morph-actor-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import {
  ASSIGNABLE_MORPH_ACTOR_KINDS,
  MORPH_ACTOR_CLASSES,
  MorphActorClass,
  morphActorKind,
} from '@shared/utils/morph-actor';
import {
  SupportTicketModerationFormValue,
  toSupportTicketUpdatePayload,
} from '../../models/support-ticket-payload.model';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import {
  supportTicketPriorityLabels,
  supportTicketStatusLabels,
} from '../../support-ticket-display.util';

/** `UpdateSupportTicketRequest`: `response` is `sometimes|string|max:5000`. */
const RESPONSE_MAX_LENGTH = 5000;

/**
 * The inline moderation form — the **entire** admin-authored surface of a
 * support ticket.
 *
 * Four fields, because four is all the contract has: `response`, `status`,
 * `priority` and the `{assigned_type, assigned_id}` pair.
 *
 * Three deliberate absences:
 *
 * - **`subject` is read-only.** The backend accepts it, but a platform
 *   operator silently rewriting the customer's own wording — with no audit
 *   trail beyond `updated_at` — is an integrity risk, so no control is built
 *   and the key is never sent (Known Limitations).
 * - **No message thread, reply composer or attachment gallery.**
 *   `SupportTicketMessage`/`Attachment`/`Link` have tables, models and (for two
 *   of them) eager-loads, but the Resource serializes no key for any of them
 *   (Constraint 6). The single `response` string is it.
 * - **No image control.** The repository would upload an unvalidated `image`,
 *   but there is no `POST /support-tickets/{id}` to `_method`-spoof against, so
 *   the update is sent as **JSON, never `FormData`** (Constraint 9).
 *
 * On success the component emits {@link saved} and the host **refetches**. The
 * response is message-only (Constraint 1) — `reviewed_by` and `reviewed_at` are
 * stamped server-side and are invisible until that refetch — so nothing is read
 * back from the mutation and no row is optimistically patched.
 */
@Component({
  selector: 'app-support-ticket-moderation-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    HasPermissionDirective,
    MorphActorSelectComponent,
  ],
  templateUrl: './support-ticket-moderation-form.component.html',
  styleUrl: './support-ticket-moderation-form.component.scss',
})
export class SupportTicketModerationFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SupportTicketsApiService);
  private readonly adminsApi = inject(AdminsApiService);
  private readonly tenantAdminsApi = inject(TenantAdminsApiService);
  private readonly vendorAdminsApi = inject(VendorAdminsApiService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly ticket = input.required<SupportTicket>();
  /** Emitted after a 200; the host refetches rather than reading the response. */
  readonly saved = output<void>();

  readonly updatePermission = SUPPORT_TICKET_PERMISSIONS.update;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly responseMaxLength = RESPONSE_MAX_LENGTH;

  readonly form = this.fb.group({
    response: this.fb.control('', [Validators.maxLength(RESPONSE_MAX_LENGTH)]),
    status: this.fb.control<SupportTicketStatus | null>(null),
    priority: this.fb.control<SupportTicketPriority | null>(null),
    // The morph pair. Both halves are plain controls so a 422 on either maps
    // onto its own field — even though neither is validated server-side, which
    // is exactly why the *client* has to be the guard (Constraint 7).
    assigned_type: this.fb.control<MorphActorClass | null>(null),
    assigned_id: this.fb.control<number | null>(null),
  });

  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));

  readonly statusOptions = translatedComputed(() =>
    Object.values(SupportTicketStatus).map((value) => ({
      value,
      label: this.statusLabels()[value] ?? String(value),
    })),
  );

  readonly priorityOptions = translatedComputed(() =>
    Object.values(SupportTicketPriority).map((value) => ({
      value,
      label: this.priorityLabels()[value] ?? String(value),
    })),
  );

  /**
   * The closed allow-list handed to the shared picker. Each entry pairs a morph
   * class with **that actor's own** list endpoint, so an id can only ever come
   * from a record that exists.
   *
   * `vendor-admins` has no `list-dropdown` route (verified against
   * `Modules/VendorAdmin/routes/admin-api.php`), so its paginated index is
   * projected to the dropdown shape here rather than a missing endpoint being
   * assumed.
   */
  readonly assigneeOptions = translatedComputed<readonly MorphActorSelectOption[]>(() => {
    const sources: Record<string, EntitySelectSource> = {
      admin: (query) => this.adminsApi.listDropdown(query.search, query.per_page, query.page),
      'tenant-admin': (query) =>
        this.tenantAdminsApi.listDropdown(query.search, query.per_page, query.page),
      'vendor-admin': (query) => this.vendorAdminOptions(query),
    };

    return ASSIGNABLE_MORPH_ACTOR_KINDS.map((kind) => ({
      kind,
      label: this.i18n.instant(`supportTickets.actors.${kind}`),
      source: sources[kind]!,
    }));
  });

  constructor() {
    // Hydrate from the fetched ticket, and re-hydrate after every refetch so
    // the form shows the server's truth (including the review stamp's effects)
    // rather than the value the operator last typed.
    effect(() => {
      const ticket = this.ticket();
      untracked(() => this.hydrate(ticket));
    });
  }

  /** Consumed by the host's `unsavedChangesGuard` delegation. */
  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.busy();
  }

  controlError(
    path: 'response' | 'status' | 'priority' | 'assigned_id' | 'assigned_type',
  ): string | null {
    const control = this.form.get(path);
    return control
      ? fieldError(control, {
          maxlength: path === 'response' ? 'supportTickets.validation.responseLength' : undefined,
        })
      : null;
  }

  reset(): void {
    this.hydrate(this.ticket());
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      if (this.form.invalid) {
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      }
      return;
    }

    const value = this.form.getRawValue() as SupportTicketModerationFormValue;

    this.api
      .updateTicket(this.ticket().id, toSupportTicketUpdatePayload(value), formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('supportTickets.form.updated');
          // The mutation carried no `data`, so there is nothing to apply.
          // Ask the host to refetch — that is the only way `reviewed_by` /
          // `reviewed_at` become visible (Constraint 1).
          this.saved.emit();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
            statusMessages: {
              // The record vanished (or never existed) between load and save.
              404: 'supportTickets.detail.notFound.title',
              // A corrupt `assigned_type` already in the row can break the
              // relation resolve on the way back out.
              500: 'supportTickets.form.error.server',
            },
          });
        },
      });
  }

  /**
   * Projects the vendor-admin index onto the dropdown shape. `VendorAdminResource`
   * carries `id` and `name` on every list row, so nothing is invented.
   */
  private vendorAdminOptions(
    query: EntitySelectQuery,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.vendorAdminsApi.list({ search: query.search, per_page: query.per_page }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((admin) => ({ id: admin.id, name: admin.name })),
            }
          : page,
      ),
    );
  }

  private hydrate(ticket: SupportTicket): void {
    const kind = morphActorKind(ticket.assigned?.type);

    // Events are emitted deliberately: the assignee picker mirrors its class
    // control's `valueChanges` into a signal, so a silent write would leave the
    // id half rendering the "choose a type first" hint on a ticket that already
    // has an assignee.
    this.form.reset({
      response: ticket.response ?? '',
      status: ticket.status ?? null,
      priority: ticket.priority ?? null,
      // A stored type outside the allow-list is not echoed back into the
      // control — round-tripping it would re-persist a value that can break
      // the next `show`.
      assigned_type: kind ? MORPH_ACTOR_CLASSES[kind] : null,
      assigned_id: kind ? (ticket.assigned?.id ?? null) : null,
    });
    this.form.markAsPristine();
  }
}
