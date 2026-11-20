import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { TenantAdminOption } from '@domain/models/tenant-admin.model';
import { Tenant } from '@domain/models/tenant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { TenantAdminsApiService } from '../../../tenant-admins/services/tenant-admins-api.service';
import { TENANT_PERMISSIONS } from '../../tenants.permissions';
import { TenantsApiService } from '../../services/tenants-api.service';
import { numericRouteId } from '@shared/utils/route-params';

type PageStatus = 'loading' | 'ready' | 'error' | 'not-found';
type AdminsStatus = 'loading' | 'ready' | 'empty' | 'forbidden' | 'error';

const TENANT_ADMINS_SHOW = 'tenant-admins.show' satisfies PermissionKey;

@Component({
  selector: 'app-tenant-owners',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatAutocompleteModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    ActionButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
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
          <h5 class="mb-0">{{ 'tenants.owners.title' | translate }}</h5>
        </mat-card-header>
        <mat-card-content>
          <div class="alert alert-warning mb-25" role="status" data-testid="owners-replace-notice">
            {{ 'tenants.owners.replaceNotice' | translate }}
          </div>

          <p class="muted-color mb-20">{{ current.name }}</p>

          @if (selected().length === 0) {
            <div class="mb-20" data-testid="owners-none-assigned">
              <app-empty-state
                icon="ri-user-star-line"
                [title]="'tenants.owners.noneAssigned.title' | translate"
                [description]="'tenants.owners.noneAssigned.description' | translate"
              />
            </div>
          } @else {
            <mat-chip-set
              class="mb-20"
              data-testid="owners-selected-chips"
              [attr.aria-label]="'tenants.owners.selectedLabel' | translate"
            >
              @for (owner of selected(); track owner.id) {
                <mat-chip (removed)="removeOwner(owner.id)">
                  {{ owner.name }} — {{ owner.email }}
                  <button
                    matChipRemove
                    type="button"
                    [attr.aria-label]="
                      'tenants.owners.removeOwner' | translate: { name: owner.name }
                    "
                  >
                    <i class="ri-close-line" aria-hidden="true"></i>
                  </button>
                </mat-chip>
              }
            </mat-chip-set>
          }

          @if (adminsStatus() === 'loading') {
            <app-loading-block layout="cards" [label]="'tenants.detail.loading' | translate" />
          } @else if (adminsStatus() === 'forbidden') {
            <div data-testid="owners-cannot-view">
              <app-empty-state
                icon="ri-lock-line"
                [title]="'tenants.owners.cannotViewAdmins' | translate"
              />
            </div>
          } @else if (adminsStatus() === 'empty') {
            <div data-testid="owners-no-admins">
              <app-empty-state
                icon="ri-user-unfollow-line"
                [title]="'tenants.owners.noAdmins' | translate"
              />
            </div>
          } @else if (adminsStatus() === 'error') {
            <app-error-state
              [title]="'tenants.detail.error.title' | translate"
              [message]="adminsError() | translate"
              [retryLabel]="'actions.retry' | translate"
              (retry)="reloadAdmins()"
            />
          } @else {
            <div class="tagus-form-group without-icon mb-20">
              <mat-form-field appearance="fill" subscriptSizing="dynamic" class="w-100">
                <mat-label>{{ 'tenants.owners.placeholder' | translate }}</mat-label>
                <input
                  matInput
                  type="text"
                  [formControl]="searchControl"
                  [matAutocomplete]="auto"
                  data-testid="owners-search"
                />
                <mat-autocomplete
                  #auto="matAutocomplete"
                  (optionSelected)="selectOwner($event.option.value)"
                >
                  @for (candidate of filteredCandidates(); track candidate.id) {
                    <mat-option [value]="candidate">
                      {{ candidate.name }} — {{ candidate.email }}
                    </mat-option>
                  }
                </mat-autocomplete>
              </mat-form-field>
            </div>
          }

          @if (ownersChanged() && selected().length === 0) {
            <div
              class="alert alert-warning mb-20"
              role="alert"
              data-testid="owners-last-owner-blocked"
            >
              {{ 'tenants.owners.lastOwnerRequired' | translate }}
            </div>
          }

          <div class="d-flex flex-wrap gap-2">
            <app-action-button
              variant="primary"
              icon="ri-save-line"
              testId="save-owners"
              [disabled]="!canSave()"
              (clicked)="confirmSave()"
            >
              {{ 'tenants.owners.actions.save' | translate }}
            </app-action-button>
            <a mat-button [routerLink]="['/tenants', current.id]">
              {{ 'tenants.owners.actions.cancel' | translate }}
            </a>
          </div>
        </mat-card-content>
      </mat-card>
    }
  `,
  styles: `
    .w-100 {
      width: 100%;
    }
  `,
})
export class TenantOwnersComponent implements CanLeaveWithUnsavedChanges {
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly tenantAdminsApi = inject(TenantAdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private saved = false;

  readonly tenantsUpdatePermission = TENANT_PERMISSIONS.update;
  readonly status = signal<PageStatus>('loading');
  readonly adminsStatus = signal<AdminsStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly adminsError = signal('errors.generic');
  readonly tenant = signal<Tenant | null>(null);
  readonly tenantId = signal<number | null>(null);
  readonly candidates = signal<readonly TenantAdminOption[]>([]);
  readonly selected = signal<readonly TenantAdminOption[]>([]);
  private readonly initialOwnerIds = signal<readonly number[]>([]);
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly searchTerm = signal('');
  readonly ownersChanged = computed(
    () => ownerIdKey(this.selected()) !== ownerIdKey(this.initialOwnerIds()),
  );

  /**
   * Saving replaces the whole owner set, so an empty selection would strip the
   * tenant of every owner. `UpdateTenantOwnerRequest` rejects that with
   * `min:1`; mirror the rule here so the operator is told before submitting
   * rather than by a 422.
   */
  readonly canSave = computed(() => this.ownersChanged() && this.selected().length > 0);

  readonly filteredCandidates = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const selectedIds = new Set(this.selected().map((owner) => owner.id));
    return this.candidates().filter((candidate) => {
      if (selectedIds.has(candidate.id)) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        candidate.name.toLowerCase().includes(term) || candidate.email.toLowerCase().includes(term)
      );
    });
  });

  constructor() {
    this.searchControl.valueChanges
      .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.searchTerm.set(value));

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          this.tenantId.set(id);
          this.selected.set([]);
          this.initialOwnerIds.set([]);
          this.saved = false;
          if (id === null) {
            this.status.set('not-found');
            this.tenant.set(null);
            return EMPTY;
          }
          return this.loadTenant(id).pipe(tap(() => this.reloadAdmins()));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  hasUnsavedChanges(): boolean {
    if (this.saved) {
      return false;
    }
    return this.ownersChanged();
  }

  reload(): void {
    const id = this.tenantId();
    if (id !== null) {
      this.loadTenant(id)
        .pipe(
          tap(() => this.reloadAdmins()),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe();
    }
  }

  reloadAdmins(): void {
    const id = this.tenantId();
    if (id === null) {
      return;
    }

    if (!this.permissions.has(this.session.admin()?.role, TENANT_ADMINS_SHOW)) {
      this.adminsStatus.set('forbidden');
      this.candidates.set([]);
      return;
    }

    this.adminsStatus.set('loading');
    this.tenantAdminsApi
      .listByTenant(id, { page: 1, per_page: 100 })
      .pipe(
        tap((page) => {
          const items = page?.items ?? [];
          this.candidates.set(items);
          this.adminsStatus.set(items.length === 0 ? 'empty' : 'ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 403) {
            this.adminsStatus.set('forbidden');
            return of(undefined);
          }
          this.adminsError.set(error.message || 'errors.generic');
          this.adminsStatus.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  selectOwner(owner: TenantAdminOption): void {
    if (this.selected().some((item) => item.id === owner.id)) {
      return;
    }
    this.selected.update((current) => [...current, owner]);
    this.searchControl.setValue('');
  }

  removeOwner(id: number): void {
    this.selected.update((current) => current.filter((owner) => owner.id !== id));
  }

  backToDetail(): void {
    const id = this.tenantId();
    void this.router.navigate(id !== null ? ['/tenants', id] : ['/tenants']);
  }

  confirmSave(): void {
    const id = this.tenantId();
    const ownerIds = this.selected().map((owner) => owner.id);
    if (id === null || !this.canSave()) {
      return;
    }

    this.confirm.run(
      {
        title: 'tenants.owners.confirmSave.title',
        body: 'tenants.owners.confirmSave.body',
        confirmLabel: 'tenants.owners.actions.save',
      },
      () => this.tenantsApi.updateOwners(id, { owner_ids: ownerIds }),
      {
        success: 'tenants.owners.saved',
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
        const owners = (tenant.owners ?? []).map<TenantAdminOption>((owner) => ({
          id: owner.id,
          name: owner.name,
          email: owner.email,
          image_url: owner.image_url,
        }));
        this.tenant.set(tenant);
        this.selected.set(owners);
        this.initialOwnerIds.set(owners.map((owner) => owner.id));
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

function ownerIdKey(owners: readonly TenantAdminOption[] | readonly number[]): string {
  return owners
    .map((owner) => (typeof owner === 'number' ? owner : owner.id))
    .sort((left, right) => left - right)
    .join(',');
}
