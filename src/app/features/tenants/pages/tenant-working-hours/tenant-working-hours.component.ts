import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, catchError, of, switchMap, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { Tenant } from '@domain/models/tenant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { WorkingHoursEditorComponent } from '@shared/components/working-hours-editor/working-hours-editor.component';
import { TENANT_PERMISSIONS } from '../../tenants.permissions';
import { TenantsApiService } from '../../services/tenants-api.service';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';

@Component({
  selector: 'app-tenant-working-hours',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    WorkingHoursEditorComponent,
  ],
  template: `
    @if (status() === 'loading') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-loading-block layout="cards" [label]="'tenants.detail.loading' | translate" />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'not-found') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-not-found-state
            [title]="'tenants.detail.notFound.title' | translate"
            [description]="'tenants.detail.notFound.description' | translate"
            [actionLabel]="'tenants.actions.backToList' | translate"
            (action)="backToDetail()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'error') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-error-state
            [title]="'tenants.detail.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (tenant(); as current) {
      <mat-card class="mb-25 tagus-card">
        <mat-card-header class="border-bottom">
          <h5 class="mb-0">{{ 'tenants.workingHours.title' | translate }}</h5>
        </mat-card-header>
        <mat-card-content>
          <div
            class="alert alert-warning mb-25"
            role="status"
            data-testid="working-hours-replace-notice"
          >
            {{ 'tenants.workingHours.replaceNotice' | translate }}
          </div>

          <p class="muted-color mb-20">{{ current.name }}</p>

          @if ((current.working_hours?.length ?? 0) === 0) {
            <div class="mb-20" data-testid="working-hours-never-configured">
              <app-empty-state
                icon="ri-time-line"
                [title]="'tenants.workingHours.notConfigured.title' | translate"
                [description]="'tenants.workingHours.notConfigured.description' | translate"
              />
            </div>
          }

          <app-working-hours-editor [initialDays]="current.working_hours ?? []" />

          <div class="d-flex flex-wrap gap-2 mt-25">
            <app-action-button
              variant="primary"
              icon="ri-save-line"
              testId="save-working-hours"
              [disabled]="!editor()?.isValid()"
              (clicked)="confirmSave()"
            >
              {{ 'tenants.workingHours.actions.save' | translate }}
            </app-action-button>
            <a mat-button [routerLink]="['/tenants', current.id]">
              {{ 'tenants.workingHours.actions.cancel' | translate }}
            </a>
          </div>
        </mat-card-content>
      </mat-card>
    }
  `,
})
export class TenantWorkingHoursComponent implements CanLeaveWithUnsavedChanges {
  readonly editor = viewChild(WorkingHoursEditorComponent);

  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private saved = false;

  readonly tenantsUpdatePermission = TENANT_PERMISSIONS.update;
  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly tenant = signal<Tenant | null>(null);
  readonly tenantId = signal<number | null>(null);

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          this.tenantId.set(id);
          if (id === null) {
            this.status.set('not-found');
            this.tenant.set(null);
            return EMPTY;
          }
          return this.loadTenant(id);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  hasUnsavedChanges(): boolean {
    if (this.saved) {
      return false;
    }
    return this.editor()?.dirty() ?? false;
  }

  reload(): void {
    const id = this.tenantId();
    if (id !== null) {
      this.loadTenant(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }

  backToDetail(): void {
    const id = this.tenantId();
    void this.router.navigate(id !== null ? ['/tenants', id] : ['/tenants']);
  }

  confirmSave(): void {
    const id = this.tenantId();
    const editor = this.editor();
    if (id === null || !editor || !editor.isValid()) {
      return;
    }

    const payload = { working_days: editor.toWorkingDays() };
    this.confirm.run(
      {
        title: 'tenants.workingHours.confirmSave.title',
        body: 'tenants.workingHours.confirmSave.body',
        confirmLabel: 'tenants.workingHours.actions.save',
      },
      () => this.tenantsApi.updateWorkingHours(id, payload),
      {
        success: 'tenants.workingHours.saved',
        onSuccess: () => {
          this.saved = true;
          void this.router.navigate(['/tenants', id]);
        },
      },
    );
  }

  private loadTenant(id: number) {
    this.status.set('loading');
    return this.tenantsApi.show(id).pipe(
      tap((tenant) => {
        if (!tenant) {
          this.status.set('not-found');
          this.tenant.set(null);
          return;
        }
        this.tenant.set(tenant);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.tenant.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
