import { DatePipe, JsonPipe, KeyValuePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, finalize, tap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { settingsWriteOptions } from '@core/api/settings-revision';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

interface SettingsHistoryEntry {
  id: number;
  revision: number;
  actor_type: string | null;
  actor_id: number | null;
  changed_at: string;
  changes: Record<string, { old: unknown; new: unknown }>;
  redacted_keys?: string[];
  reason?: string;
  restorable: boolean;
  before_policy?: Record<string, unknown> | null;
  after_policy?: Record<string, unknown> | null;
}

interface SettingsRestoreResult {
  rollout?: { status: string } | null;
}

interface SettingsRestorePreview {
  entry_id: number;
  revision: number;
  changes: SettingsHistoryEntry['changes'];
  expired: boolean;
  approval_required: boolean;
  audience_valid: boolean;
  audience_errors: Record<string, string[]> | [];
}

@Component({
  selector: 'app-settings-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, JsonPipe, KeyValuePipe, TranslatePipe, ActionButtonComponent, AlertComponent],
  template: `
    <section class="mt-4">
      <app-action-button variant="secondary" (clicked)="toggle()">
        {{
          (opened() ? 'settingsRevision.history.hide' : 'settingsRevision.history.show') | translate
        }}
      </app-action-button>
      @if (opened()) {
        @if (error(); as message) {
          <app-alert tone="warning">{{ message | translate }}</app-alert>
          <app-action-button variant="secondary" (clicked)="load()">{{
            'actions.retry' | translate
          }}</app-action-button>
        } @else if (loading()) {
          <p role="status">{{ 'settingsRevision.history.loading' | translate }}</p>
        } @else {
          @if (requiresReason() && canWrite() && entries().length > 0) {
            <label class="d-flex flex-column mb-3">
              {{ 'settingsRevision.history.reason' | translate }}
              <textarea
                rows="2"
                maxlength="500"
                [value]="restoreReason()"
                (input)="restoreReason.set($any($event.target).value)"
              ></textarea>
            </label>
          }
          @for (item of entries(); track item.id) {
            <details class="mt-3">
              <summary>
                {{ item.changed_at | date: 'medium' }}
                · {{ 'settingsRevision.history.version' | translate: { revision: item.revision } }}
                @if (item.actor_type && item.actor_id !== null) {
                  · <bdi>{{ item.actor_type }} #{{ item.actor_id }}</bdi>
                }
              </summary>
              @if (item.reason) {
                <p>{{ item.reason }}</p>
              }
              <dl>
                @for (change of item.changes | keyvalue; track change.key) {
                  <dt>
                    <bdi>{{ change.key }}</bdi>
                  </dt>
                  @if (item.redacted_keys?.includes(change.key)) {
                    <dd>{{ 'settingsRevision.history.redacted' | translate }}</dd>
                  } @else {
                    <dd>
                      <bdi>{{ change.value.old | json }}</bdi>
                      → <bdi>{{ change.value.new | json }}</bdi>
                    </dd>
                  }
                }
              </dl>
              @if (item.before_policy || item.after_policy) {
                <details>
                  <summary>{{ 'settingsRevision.history.policySnapshots' | translate }}</summary>
                  <dl>
                    <dt>{{ 'settingsRevision.history.beforePolicy' | translate }}</dt>
                    <dd>
                      <pre><bdi>{{ item.before_policy | json }}</bdi></pre>
                    </dd>
                    <dt>{{ 'settingsRevision.history.afterPolicy' | translate }}</dt>
                    <dd>
                      <pre><bdi>{{ item.after_policy | json }}</bdi></pre>
                    </dd>
                  </dl>
                </details>
              }
              @if (previewRestore() && item.restorable) {
                <app-action-button
                  [disabled]="restoring() || previewing()"
                  (clicked)="previewEntry(item.id)"
                  >{{ 'settingsRevision.history.previewRestore' | translate }}</app-action-button
                >
                @if (previewError()?.id === item.id) {
                  <app-alert tone="warning">{{ previewError()?.message | translate }}</app-alert>
                }
                @if (preview(); as candidate) {
                  @if (candidate.entry_id === item.id) {
                    <div class="mt-2">
                      @if (candidate.approval_required) {
                        <app-alert tone="info">{{
                          'settingsRevision.history.approvalRequired' | translate
                        }}</app-alert>
                      }
                      @if (candidate.expired) {
                        <app-alert tone="warning">{{
                          'settingsRevision.history.expiredPolicy' | translate
                        }}</app-alert>
                      }
                      @if (!candidate.audience_valid) {
                        @for (message of audienceErrors(); track $index) {
                          <app-alert tone="warning">{{ message }}</app-alert>
                        }
                      }
                      <dl>
                        @for (change of candidate.changes | keyvalue; track change.key) {
                          <dt>
                            <bdi>{{ change.key }}</bdi>
                          </dt>
                          <dd>
                            <bdi>{{ change.value.old | json }}</bdi> →
                            <bdi>{{ change.value.new | json }}</bdi>
                          </dd>
                        } @empty {
                          <dd>{{ 'settingsRevision.history.noRestoreChanges' | translate }}</dd>
                        }
                      </dl>
                    </div>
                  }
                }
              }
              @if (canWrite() && item.restorable) {
                <app-action-button
                  variant="secondary"
                  [disabled]="
                    restoring() ||
                    dirty() ||
                    !revision() ||
                    !canRestoreEntry(item.id) ||
                    (requiresReason() && !restoreReason().trim())
                  "
                  (clicked)="restore(item.id)"
                >
                  {{ 'settingsRevision.history.restore' | translate }}
                </app-action-button>
              }
            </details>
          } @empty {
            <p>{{ 'settingsRevision.history.empty' | translate }}</p>
          }
        }
      }
    </section>
  `,
})
export class SettingsHistoryComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private request = 0;
  private previewRequest = 0;

  readonly path = input.required<string>();
  readonly revision = input<string | null>(null);
  readonly dirty = input(false);
  readonly canWrite = input(false);
  readonly requiresReason = input(false);
  readonly pendingApprovalMessage = input<string | null>(null);
  readonly previewRestore = input(false);
  readonly restored = output<void>();
  readonly restorePending = output<boolean>();

  readonly opened = signal(false);
  readonly entries = signal<readonly SettingsHistoryEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly restoreReason = signal('');
  readonly restoring = signal(false);
  readonly previewing = signal(false);
  readonly preview = signal<SettingsRestorePreview | null>(null);
  readonly previewError = signal<{ id: number; message: string } | null>(null);
  readonly audienceErrors = computed(() =>
    Object.values(this.preview()?.audience_errors ?? {}).flat(),
  );

  constructor() {
    effect(() => {
      this.path();
      this.request++;
      this.opened.set(false);
      this.entries.set([]);
      this.loading.set(false);
      this.error.set(null);
      this.restoreReason.set('');
      this.clearPreview();
    });
    effect(() => {
      this.revision();
      untracked(() => {
        this.clearPreview();
        if (this.opened() && !this.restoring()) this.load();
      });
    });
  }

  toggle(): void {
    this.opened.update((opened) => !opened);
    if (this.opened()) this.load();
  }

  load(): void {
    const current = ++this.request;
    this.loading.set(true);
    this.error.set(null);
    this.api
      .get<readonly SettingsHistoryEntry[]>(`${this.path()}/history`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (entries) => {
          if (current !== this.request) return;
          this.entries.set(entries ?? []);
          this.loading.set(false);
        },
        error: () => {
          if (current !== this.request) return;
          this.error.set('settingsRevision.history.unavailable');
          this.loading.set(false);
        },
      });
  }

  previewEntry(id: number): void {
    const revision = this.revision();
    if (!revision || this.restoring() || this.previewing() || !this.previewRestore()) return;
    this.clearPreview();
    const request = this.previewRequest;
    this.previewing.set(true);
    this.api
      .get<SettingsRestorePreview>(`${this.path()}/history/${id}/preview`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          if (request !== this.previewRequest) return;
          this.previewing.set(false);
          if (!data || data.entry_id !== id || String(data.revision) !== revision) {
            this.previewError.set({ id, message: 'settingsRevision.history.stalePreview' });
            return;
          }
          this.preview.set(data);
        },
        error: (error: ApiError) => {
          if (request !== this.previewRequest) return;
          this.previewing.set(false);
          this.previewError.set({ id, message: error.message || 'errors.generic' });
        },
      });
  }

  canRestoreEntry(id: number): boolean {
    if (!this.previewRestore()) return true;
    const candidate = this.preview();
    return (
      candidate?.entry_id === id &&
      String(candidate.revision) === this.revision() &&
      candidate.audience_valid &&
      Object.keys(candidate.changes).length > 0
    );
  }

  restore(id: number): void {
    const path = this.path();
    const revision = this.revision();
    const reason = this.restoreReason().trim();
    if (
      !revision ||
      this.restoring() ||
      !this.canWrite() ||
      this.dirty() ||
      !this.canRestoreEntry(id) ||
      (this.requiresReason() && !reason)
    )
      return;

    this.confirm.run(
      {
        title: 'settingsRevision.history.restore',
        body: 'settingsRevision.history.confirm',
        confirmLabel: 'settingsRevision.history.restore',
        destructive: true,
      },
      () => {
        if (
          this.path() !== path ||
          this.revision() !== revision ||
          !this.canWrite() ||
          this.dirty() ||
          !this.canRestoreEntry(id) ||
          this.restoring()
        ) {
          return EMPTY;
        }
        this.restoring.set(true);
        this.restorePending.emit(true);
        return this.api
          .post<SettingsRestoreResult>(
            `${path}/history/${id}/restore`,
            this.requiresReason() ? { reason } : undefined,
            settingsWriteOptions(revision),
          )
          .pipe(
            tap(() => this.finishRestore()),
            finalize(() => this.finishRestore()),
          );
      },
      {
        success: (result) =>
          this.pendingApprovalMessage() && result?.rollout?.status === 'pending_approval'
            ? this.pendingApprovalMessage()!
            : 'settingsRevision.history.restored',
        onSuccess: () => {
          this.clearPreview();
          this.restoreReason.set('');
          this.restored.emit();
          this.load();
        },
        onError: (error: ApiError) => {
          if (error.statusCode !== 409) return false;
          this.error.set(
            error.errors?.['code']?.includes('settings_revision_conflict')
              ? 'settingsRevision.conflict'
              : error.message || 'settingsRevision.conflict',
          );
          return true;
        },
      },
    );
  }

  private clearPreview(): void {
    this.previewRequest++;
    this.preview.set(null);
    this.previewError.set(null);
    this.previewing.set(false);
  }

  private finishRestore(): void {
    if (!this.restoring()) return;
    this.restoring.set(false);
    if (!this.destroyRef.destroyed) this.restorePending.emit(false);
  }
}
