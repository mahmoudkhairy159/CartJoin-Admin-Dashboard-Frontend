import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { tap } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { OperationsActorType } from '@domain/enums/operations-actor-type';
import { ServiceCaseStatus, ServiceCaseStatusValues } from '@domain/enums/service-case-status';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { TimeFieldComponent } from '@shared/components/time-field/time-field.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { toBackendDateTime, toInputDateTimeParts } from '@shared/utils/date-time-parts';
import { createDetailPage } from '@shared/utils/detail-page';
import { OperationsApiService } from './operations-api.service';
import { CaseCommand, CaseEvent, ServiceCase } from './operations.models';
import { OPERATIONS_PERMISSIONS } from './operations.permissions';

@Component({
  selector: 'app-operations-case-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ActionButtonComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    HasPermissionDirective,
    ActorReferenceComponent,
    DateFieldComponent,
    TimeFieldComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './operations-case-detail.component.html',
  styleUrl: './operations.component.scss',
})
export class OperationsCaseDetailComponent {
  private readonly api = inject(OperationsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  readonly permissions = OPERATIONS_PERMISSIONS;
  readonly statuses = ServiceCaseStatus;
  readonly outcomes = [
    ServiceCaseStatus.WARNING,
    ServiceCaseStatus.RESOLVED,
    ServiceCaseStatus.DISMISSED,
  ];
  readonly statusLabels = translatedComputed(() =>
    Object.fromEntries(
      ServiceCaseStatusValues.map((value) => [
        value,
        this.i18n.instant(`operations.status.${value}`),
      ]),
    ),
  );
  readonly tabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    { id: 'history', labelKey: 'operations.history', icon: 'ri-history-line' },
  ];
  readonly history = signal<CaseEvent[]>([]);
  readonly historyBefore = signal<number | null>(null);
  readonly historyLoading = signal(false);
  readonly reviewers = signal<{ id: number; name: string }[]>([]);
  readonly reviewersLoading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly validation = signal<string[]>([]);
  readonly saved = signal(false);
  readonly conflict = signal(false);
  private readonly updated = signal<ServiceCase | null>(null);
  private loadedId = 0;
  private historyVersion = 0;
  private reviewerVersion = 0;
  private readonly keys = new Map<string, { body: string; key: string }>();
  message = '';
  outcome: ServiceCaseStatus | null = null;
  ownerId: number | null = null;
  dueDate = '';
  dueTime = '';
  dueChanged = false;
  get dueInvalid(): boolean {
    return (
      this.dueChanged &&
      (!!this.dueDate !== !!this.dueTime ||
        (!!this.dueDate && !toBackendDateTime(this.dueDate, this.dueTime)))
    );
  }
  private readonly detail = createDetailPage<ServiceCase>({
    route: this.route,
    fetch: (id) =>
      this.api.show(id).pipe(
        tap((data) => {
          if (data) this.receive(data);
        }),
      ),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly loadError = this.detail.errorMessage;
  readonly record = computed(() => {
    const current = this.detail.record();
    const update = this.updated();
    return current && update?.id === current.id && update.revision >= current.revision
      ? update
      : current;
  });
  readonly active = computed(() => {
    const status = this.record()?.status;
    return (
      status === ServiceCaseStatus.OPEN ||
      status === ServiceCaseStatus.RESPONSE_RECEIVED ||
      status === ServiceCaseStatus.WARNING
    );
  });

  reload(): void {
    if (this.busy()) return;
    this.clearFeedback();
    this.detail.reload();
  }
  backToList(): void {
    void this.router.navigate(['/marketplace-operations']);
  }
  hasUnsavedChanges(): boolean {
    return (
      this.busy() ||
      !!this.message.trim() ||
      this.dueChanged ||
      (!!this.record() && this.ownerId !== this.record()?.owner_id)
    );
  }
  discard(): void {
    if (this.busy()) return;
    this.message = '';
    this.outcome = null;
    this.ownerId = this.record()?.owner_id ?? null;
    this.setDue(this.record()?.due_at ?? null);
    this.dueChanged = false;
  }
  actor(event: CaseEvent): { id: number; name: string | null; type: string } | null {
    if (!event.actor_id) return null;
    const type =
      event.actor_type === OperationsActorType.PLATFORM
        ? 'admin'
        : event.actor_type === OperationsActorType.TENANT
          ? 'tenant_admin'
          : event.actor_type === OperationsActorType.VENDOR
            ? 'vendor_admin'
            : null;
    return type ? { id: event.actor_id, name: event.actor_name, type } : null;
  }
  timestamp(value: unknown): string | null {
    return typeof value === 'string' ? value : null;
  }
  referenceId(value: unknown): number | null {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  loadReviewers(): void {
    const current = this.record();
    if (!current || this.reviewersLoading()) return;
    const version = ++this.reviewerVersion;
    this.reviewersLoading.set(true);
    this.api
      .reviewers(current.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.reviewerVersion || this.record()?.id !== current.id) return;
          this.reviewers.set(data ?? []);
          this.reviewersLoading.set(false);
        },
        error: (error: ApiError) => {
          if (version !== this.reviewerVersion) return;
          this.reviewersLoading.set(false);
          this.fail(error);
        },
      });
  }
  review(): void {
    const current = this.record();
    if (
      !current ||
      !this.outcome ||
      !this.active() ||
      this.busy() ||
      this.refreshing() ||
      this.message.trim().length < 10
    )
      return;
    const command = {
      expected_revision: current.revision,
      message: this.message.trim(),
      outcome: this.outcome,
    };
    this.mutate(current, 'review', command, (payload) =>
      this.api.review(current.id, { ...payload, outcome: command.outcome }),
    );
  }
  assign(): void {
    const current = this.record();
    if (
      !current ||
      !this.ownerId ||
      this.dueInvalid ||
      !this.active() ||
      this.busy() ||
      this.refreshing() ||
      this.message.trim().length < 10
    )
      return;
    const command = {
      expected_revision: current.revision,
      message: this.message.trim(),
      owner_id: this.ownerId,
      ...(this.dueChanged ? { due_at: toBackendDateTime(this.dueDate, this.dueTime) } : {}),
    };
    this.mutate(current, 'assign', command, (payload) =>
      this.api.assign(current.id, {
        ...payload,
        owner_id: command.owner_id,
        ...(this.dueChanged ? { due_at: command.due_at } : {}),
      }),
    );
  }
  olderEvents(): void {
    const current = this.record();
    const before = this.historyBefore();
    if (!current || !before || this.historyLoading()) return;
    const version = ++this.historyVersion;
    this.historyLoading.set(true);
    this.api
      .events(current.id, before)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.historyVersion || this.record()?.id !== current.id) return;
          this.historyLoading.set(false);
          if (!data) return;
          this.mergeHistory(data.items);
          this.historyBefore.set(data.next_before_id);
        },
        error: (error: ApiError) => {
          if (version !== this.historyVersion) return;
          this.historyLoading.set(false);
          this.fail(error);
        },
      });
  }
  private receive(data: ServiceCase, resetDraft = false): void {
    const sameCase = data.id === this.loadedId;
    const ownerChanged = sameCase && this.ownerId !== this.record()?.owner_id;
    if (data.id !== this.loadedId) {
      this.loadedId = data.id;
      this.updated.set(null);
      this.message = '';
      this.reviewers.set([]);
      this.reviewersLoading.set(false);
      ++this.reviewerVersion;
      ++this.historyVersion;
      this.historyLoading.set(false);
      this.history.set(data.events ?? []);
      this.historyBefore.set(data.history_before_id ?? null);
      this.keys.clear();
    } else {
      const previousRevision = Math.max(0, ...this.history().map((event) => event.result_revision));
      const incomingRevision = Math.min(
        ...(data.events ?? []).map((event) => event.result_revision),
      );
      if (Number.isFinite(incomingRevision) && incomingRevision > previousRevision + 1) {
        // A busy conversation can add more than the newest100 window between reads. Reopen the cursor to bridge that gap.
        ++this.historyVersion;
        this.historyLoading.set(false);
        this.historyBefore.set(
          data.events?.length ? Math.min(...data.events.map((event) => event.id)) : null,
        );
      }
      this.mergeHistory(data.events ?? []);
    }
    if (!sameCase || resetDraft) this.outcome = null;
    if (!sameCase || resetDraft || !ownerChanged) this.ownerId = data.owner_id;
    if (!sameCase || resetDraft || !this.dueChanged) {
      this.setDue(data.due_at);
      this.dueChanged = false;
    }
  }
  private setDue(value: string | null): void {
    const parts = toInputDateTimeParts(value);
    this.dueDate = parts.date;
    this.dueTime = parts.time;
  }
  private mergeHistory(events: CaseEvent[]): void {
    this.history.update((current) =>
      [...new Map([...current, ...events].map((event) => [event.id, event])).values()].sort(
        (a, b) => a.id - b.id,
      ),
    );
  }
  private mutate(
    current: ServiceCase,
    operation: string,
    command: Omit<CaseCommand, 'idempotency_key'>,
    send: (payload: CaseCommand) => ReturnType<OperationsApiService['review']>,
  ): void {
    const action = `${operation}-${current.id}`;
    const body = JSON.stringify(command);
    const previous = this.keys.get(action);
    const replay = previous?.body === body ? previous : { body, key: crypto.randomUUID() };
    this.keys.set(action, replay);
    this.busy.set(true);
    this.clearFeedback();
    send({ ...command, idempotency_key: replay.key })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          this.busy.set(false);
          if (!data) {
            this.error.set('operations.error');
            return;
          }
          if (this.record()?.id !== current.id) return;
          this.updated.set(data);
          this.receive(data, true);
          this.message = '';
          this.saved.set(true);
          this.detail.reload();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.fail(error);
        },
      });
  }
  private clearFeedback(): void {
    this.error.set('');
    this.validation.set([]);
    this.saved.set(false);
    this.conflict.set(false);
  }
  private fail(error: ApiError): void {
    this.error.set(error.message || 'operations.error');
    this.conflict.set(error.statusCode === 409);
    this.validation.set(
      Object.entries(error.errors ?? {})
        .filter(([field]) => field !== 'code')
        .flatMap(([, values]) => values)
        .filter((value): value is string => typeof value === 'string'),
    );
  }
}
