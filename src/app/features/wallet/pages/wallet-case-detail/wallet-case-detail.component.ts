import { CopyButtonComponent } from '@shared/components/copy-button/copy-button.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, take, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import {
  WalletAccountLifecycleResult,
  WalletReconciliationCaseRow,
} from '@domain/models/wallet.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { actorLabelKey } from '@shared/utils/actor-label';
import { PageStatus } from '@shared/utils/page-status';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  AccountFreezeDialogComponent,
  AccountFreezeDialogData,
  WalletAccountLifecycleAction,
} from '../../components/account-freeze-dialog/account-freeze-dialog.component';
import { WalletApiService } from '../../services/wallet-api.service';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import {
  isWalletUuid,
  walletCaseEvidence,
  walletCaseSeverityLabels,
  walletCaseSeverityVariant,
  walletCaseStatusLabels,
  walletCaseStatusVariant,
  walletCaseTypeLabels,
  walletChipValue,
} from '../../wallet-display.util';

/** The `app-actor-reference` input shape for the case's `assigned_to` morph. */
interface WalletCaseActorLike {
  id: number;
  name?: string | null;
  type?: string | null;
}

/**
 * `GET /wallet/reconciliation-cases/{case}` — one reconciliation case.
 *
 * Contract details that shape this screen:
 *
 * - **The id is a UUID**, constrained `whereUuid('case')`. A non-UUID never
 *   reaches the controller (Laravel answers 404), so a malformed route param is
 *   short-circuited into the not-found state here rather than spent on a
 *   request that cannot succeed. An unknown UUID raises
 *   `WalletNotFoundException` → 404 `wallet-not-found`, which is also
 *   not-found — never a sign-out (hard rule 3).
 * - **The payload is a raw DB row.** `showPlatformCase()` goes through
 *   `DB::table(...)->first()`, so *no* model cast applies: `evidence` arrives as
 *   a JSON **string** (parsed as `array` on the list route) and the timestamps
 *   as offset-less SQL datetimes. `walletCaseEvidence()` normalizes the first;
 *   `formatBackendUtcDateTime` normalizes the second. Every field is optional
 *   and nothing is `Object.keys()`-ed to build UI.
 * - **`status`, `severity` and `case_type` are bare ints with no `*_label`** —
 *   mapped from the generated enums, degrading to a neutral chip carrying the
 *   raw code.
 * - There is no resolve, dismiss or assign endpoint on this guard, so the
 *   header carries only the two compliance transitions and navigation.
 */
@Component({
  selector: 'app-wallet-case-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CopyButtonComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    TranslatePipe,
    ActionButtonComponent,
    ActorReferenceComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-case-detail.component.html',
  styleUrl: './wallet-case-detail.component.scss',
})
export class WalletCaseDetailComponent {
  private readonly api = inject(WalletApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = WALLET_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<WalletReconciliationCaseRow | null>(null);

  readonly statusLabels = translatedComputed(() => walletCaseStatusLabels(this.i18n));
  readonly severityLabels = translatedComputed(() => walletCaseSeverityLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => walletCaseTypeLabels(this.i18n));

  /** Labels for the keys of the raw row the viewer recognises. */
  readonly rawLabels = translatedComputed<Readonly<Record<string, string>>>(() => ({
    id: this.i18n.instant('wallet.cases.raw.id'),
    public_id: this.i18n.instant('wallet.cases.columns.reference'),
    tenant_id: this.i18n.instant('wallet.cases.columns.tenant'),
    wallet_account_id: this.i18n.instant('wallet.cases.columns.account'),
    case_type: this.i18n.instant('wallet.cases.columns.type'),
    severity: this.i18n.instant('wallet.cases.columns.severity'),
    status: this.i18n.instant('wallet.cases.columns.status'),
    deduplication_key: this.i18n.instant('wallet.cases.raw.deduplicationKey'),
    expected_amount: this.i18n.instant('wallet.cases.fields.expected'),
    actual_amount: this.i18n.instant('wallet.cases.fields.actual'),
    difference_amount: this.i18n.instant('wallet.cases.columns.difference'),
    assigned_to_type: this.i18n.instant('wallet.cases.raw.assignedToType'),
    assigned_to_id: this.i18n.instant('wallet.cases.raw.assignedToId'),
    resolution_note: this.i18n.instant('wallet.cases.fields.resolutionNote'),
    compensating_ledger_entry_id: this.i18n.instant('wallet.cases.raw.compensatingEntry'),
    detected_at: this.i18n.instant('wallet.cases.columns.detectedAt'),
    last_detected_at: this.i18n.instant('wallet.cases.fields.lastDetectedAt'),
    resolved_at: this.i18n.instant('wallet.cases.fields.resolvedAt'),
    created_at: this.i18n.instant('wallet.cases.fields.createdAt'),
    updated_at: this.i18n.instant('wallet.cases.fields.updatedAt'),
  }));

  readonly severityValue = computed(() => walletChipValue(this.record()?.severity));
  readonly statusValue = computed(() => walletChipValue(this.record()?.status));

  severityVariant = walletCaseSeverityVariant;
  statusVariant = walletCaseStatusVariant;

  readonly title = computed(() => {
    const current = this.record();
    if (!current) {
      return '';
    }
    return typeof current.public_id === 'string' && current.public_id
      ? current.public_id
      : `#${current.id ?? ''}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) {
      return '';
    }
    return typeof current.case_type === 'number'
      ? (this.typeLabels()[current.case_type] ?? `#${current.case_type}`)
      : this.emptyValue();
  });

  /** `evidence`: parsed object on the list route, raw JSON string here. */
  readonly evidence = computed(() => {
    const current = this.record();
    return current ? walletCaseEvidence(current) : null;
  });

  /**
   * The assignee as the shared `app-actor-reference` input. `assigned_to_type`
   * is a raw PHP FQCN (the module never calls `enforceMorphMap`), so the
   * actor's display name is the translated actor kind and the destination is
   * resolved inside the actor component — echoing the class would leak the
   * backend's namespace layout. `null` renders the neutral "unassigned" copy.
   */
  readonly assigneeActor = computed<WalletCaseActorLike | null>(() => {
    const current = this.record();
    if (!current || typeof current.assigned_to_id !== 'number') {
      return null;
    }
    const key = actorLabelKey(current.assigned_to_type, 'wallet.actors');
    return {
      id: current.assigned_to_id,
      type: current.assigned_to_type ?? null,
      name: key ? this.i18n.instant(key) : this.i18n.instant('wallet.actors.unknown'),
    };
  });

  readonly assigneeReferenceId = computed(() => {
    const actor = this.assigneeActor();
    return actor && actorLabelKey(actor.type, 'wallet.actors') ? actor.id : null;
  });

  readonly tenantId = computed<number | null>(() => {
    const value = this.record()?.tenant_id;
    return typeof value === 'number' ? value : null;
  });

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const caseId = params.get('caseId')?.trim() ?? '';
          // `whereUuid` means a non-UUID is a guaranteed 404. Fail here rather
          // than spend a request on it — the rendered outcome is identical.
          if (!isWalletUuid(caseId)) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(caseId)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  backToList(): void {
    void this.router.navigate(['/wallet', 'reconciliation-cases']);
  }

  tenantName(): string {
    const id = this.tenantId();
    return id === null ? this.emptyValue() : (this.tenantLookup.nameFor(id) ?? `#${id}`);
  }

  /** Internal `wallet_accounts.id`; no admin route resolves it, so no link. */
  accountLabel(): string {
    const accountId = this.record()?.account_public_id;
    if (accountId) return accountId;
    const value = this.record()?.wallet_account_id;
    return typeof value === 'number' ? `#${value}` : this.emptyValue();
  }

  /** Money strings — verbatim, never parsed. */
  money(key: 'expected_amount' | 'actual_amount' | 'difference_amount'): string {
    const value = this.record()?.[key];
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  text(key: 'deduplication_key' | 'resolution_note'): string {
    const value = this.record()?.[key];
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  dateTime(
    key: 'detected_at' | 'last_detected_at' | 'resolved_at' | 'created_at' | 'updated_at',
  ): string {
    const value = this.record()?.[key];
    // The show route's raw SQL datetimes carry no offset; the shared formatter
    // treats an offset-less backend value as UTC, so both shapes resolve here.
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'medium', this.emptyValue())
      : this.emptyValue();
  }

  severityLabel(): string {
    const value = this.severityValue();
    return value === null ? this.emptyValue() : (this.severityLabels()[value] ?? `#${value}`);
  }

  statusLabel(): string {
    const value = this.statusValue();
    return value === null ? this.emptyValue() : (this.statusLabels()[value] ?? `#${value}`);
  }

  emptyValue(): string {
    return this.i18n.instant('wallet.emptyValue');
  }

  openLifecycleDialog(action: WalletAccountLifecycleAction): void {
    const accountPublicId = this.record()?.account_public_id;
    if (!accountPublicId || !this.tenantId()) return;
    const data: AccountFreezeDialogData = { action, tenantId: this.tenantId(), accountPublicId };

    this.dialog
      .open<
        AccountFreezeDialogComponent,
        AccountFreezeDialogData,
        WalletAccountLifecycleResult | null
      >(AccountFreezeDialogComponent, { data, width: '520px', autoFocus: 'first-tabbable' })
      .afterClosed()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          // Re-read the case rather than patch it: the account transition may
          // have moved the case on the server, and this page never guesses.
          this.reload();
        }
      });
  }

  private load(caseId: string) {
    const isRefresh = this.record()?.public_id === caseId;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.showCase(caseId).pipe(
      tap((record) => {
        this.refreshing.set(false);
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        // 404 means "no such case" — render not-found, never sign out.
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
