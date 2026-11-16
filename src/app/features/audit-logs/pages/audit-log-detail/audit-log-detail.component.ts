import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { AuditLog } from '@domain/models/audit-log.model';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { DefinitionListComponent } from '@shared/components/definition-list/definition-list.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { EntityType } from '@shared/utils/entity-destinations';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { AUDIT_LOG_PERMISSIONS } from '../../audit-logs.permissions';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import {
  auditDescriptionText,
  auditEventLabel,
  auditEventVariant,
  auditTypeDestination,
  auditTypeWithId,
  auditTypeLabel,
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
    RelativeDateComponent,
    DetailSectionComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    TranslatePipe,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityLinkComponent,
    DefinitionListComponent,
    JsonViewerComponent,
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

  readonly permissions = AUDIT_LOG_PERMISSIONS;

  private readonly detail = createDetailPage<AuditLog>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly eventVariant = auditEventVariant;
  readonly description = translatedComputed(() =>
    this.record() ? auditDescriptionText(this.i18n, this.record()!) : '',
  );
  readonly hasProperties = computed(() => {
    const data = this.record()?.properties;
    return data != null && (typeof data !== 'object' || Object.keys(data).length > 0);
  });

  readonly title = translatedComputed(() => {
    const current = this.record();
    return current ? auditEventLabel(this.i18n, current.event) : '';
  });

  /** Only the keys this feature recognises; the viewer humanizes the rest. */
  readonly propertyLabels = translatedComputed<Readonly<Record<string, string>>>(() => ({
    attributes: this.i18n.instant('auditLogs.properties.attributes'),
    old: this.i18n.instant('auditLogs.properties.old'),
  }));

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

  subjectKind(record: AuditLog): string {
    return auditTypeLabel(this.i18n, record.subject_type);
  }
  causerKind(record: AuditLog): string {
    return auditTypeLabel(this.i18n, record.causer_type);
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
    return auditEventLabel(this.i18n, record.event);
  }

  logNameLabel(record: AuditLog): string {
    return record.log_name?.trim() || this.emptyValue();
  }

  emptyValue(): string {
    return this.i18n.instant('auditLogs.emptyValue');
  }
}
