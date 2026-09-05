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
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { AuditLog } from '@domain/models/audit-log.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { EntityType } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { AUDIT_LOG_PERMISSIONS } from '../../audit-logs.permissions';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import {
  auditDescriptionText,
  auditEventVariant,
  auditTypeDestination,
  auditTypeWithId,
} from '../../audit-log-display.util';

/**
 * Read-only audit entry. `GET /audit-logs/{id}` returns a single
 * `AuditLogResource`; the module has no write route, so the header carries
 * navigation only — no edit, no delete, no status action.
 *
 * The interesting payload is `properties`: redacted, untyped JSON whose shape
 * varies per event. It renders through the shared `app-json-viewer`, which
 * tolerates any key set and falls back to pretty-printed JSON for nested
 * values — never a fixed field list.
 *
 * There are **no related tabs**. Scoping the list to this entry's subject
 * would need `subjectType` (a raw FQCN string) *and* `subjectId` together, but
 * `RELATED_LIST_SCOPE` carries numeric filters only, so a tab would either
 * guess or silently drop the type half. Recorded as AUDIT-OPEN-3 rather than
 * shipped as an approximate filter.
 */
@Component({
  selector: 'app-audit-log-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    JsonViewerComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './audit-log-detail.component.html',
  styleUrl: './audit-log-detail.component.scss',
})
export class AuditLogDetailComponent {
  private readonly api = inject(AuditLogsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = AUDIT_LOG_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<AuditLog | null>(null);

  readonly eventVariant = auditEventVariant;

  readonly title = translatedComputed(() => {
    const current = this.record();
    return current ? auditDescriptionText(this.i18n, current) : '';
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? `#${current.id}` : '';
  });

  /** Only the keys this feature recognises; the viewer humanizes the rest. */
  readonly propertyLabels = translatedComputed<Readonly<Record<string, string>>>(() => ({
    attributes: this.i18n.instant('auditLogs.properties.attributes'),
    old: this.i18n.instant('auditLogs.properties.old'),
  }));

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

  reload(): void {
    this.reloadRequest.next();
  }

  backToList(): void {
    void this.router.navigate(['/audit-logs']);
  }

  /** "Platform" for a null `tenant_id` — the column is nullable in the schema. */
  tenantName(record: AuditLog): string {
    if (record.tenant_id === null || record.tenant_id === undefined) {
      return this.i18n.instant('auditLogs.platformScope');
    }
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  subjectLabel(record: AuditLog): string {
    return auditTypeWithId(this.i18n, record.subject_type, record.subject_id);
  }

  causerLabel(record: AuditLog): string {
    return auditTypeWithId(this.i18n, record.causer_type, record.causer_id);
  }

  /** `null` whenever the morph basename has no implemented, guarded route. */
  subjectDestination(record: AuditLog): EntityType | null {
    return auditTypeDestination(record.subject_type);
  }

  causerDestination(record: AuditLog): EntityType | null {
    return auditTypeDestination(record.causer_type);
  }

  eventLabel(record: AuditLog): string {
    return record.event?.trim() || this.emptyValue();
  }

  logNameLabel(record: AuditLog): string {
    return record.log_name?.trim() || this.emptyValue();
  }

  emptyValue(): string {
    return this.i18n.instant('auditLogs.emptyValue');
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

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
        // The controller returns an explicit 404 envelope for an unknown id
        // (`errorResponse([], __('auditlog::app.not-found'), 404)`). 404 is
        // "not found", never a session error — the operator is never signed
        // out (CLAUDE.md hard rule 3).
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
