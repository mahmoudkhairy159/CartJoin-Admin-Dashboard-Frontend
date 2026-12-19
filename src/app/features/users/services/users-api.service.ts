/**
 * The single users API owner — shopper accounts under the `admin-api` guard.
 *
 * Every path and verb below is verified against
 * `Modules/User/routes/admin-api.php`; the module's quirks (POST toggle verb,
 * message-only writes, filter-method-name export params) are encoded here so
 * the screens never re-derive them.
 */
import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { User } from '@domain/models/user.model';
import { validateUserImportFile } from '@shared/validators/user.validators';
import { CustomerClosure, DuplicateCustomerCase } from '../models/customer-operations.model';
import { UserListQuery } from '../models/user-filters.model';
import { UserCreatePayload, UserUpdatePayload } from '../models/user-payload.model';

export interface UserWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class UsersApiService extends CrudApiService<User, number> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'users', {
      // POST /users/{id}/toggle-is-active — Users is the one POST toggle
      // resource; see the verb table in CrudApiService (rule 13).
      toggleActiveVerb: 'POST',
      importFileValidator: validateUserImportFile,
    });
  }

  override list(query: UserListQuery = {}): Observable<Paginated<User> | undefined> {
    return this.api.get<Paginated<User>>(this.resourcePath, {
      params: toQueryParams(toUserQueryRecord(query)),
    });
  }

  /**
   * `GET /users/tenant/{tenantId}` — the literal-segment tenant slice. Unlike
   * `index()`, `indexTenantUsers()` is hand-written and never reads
   * `sortBy`/`sortDirection`, so they are not forwarded.
   */
  listByTenant(
    tenantId: number,
    query: Omit<UserListQuery, 'sort' | 'tenantId'> = {},
  ): Observable<Paginated<User> | undefined> {
    return this.api.get<Paginated<User>>(`${this.resourcePath}/tenant/${tenantId}`, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        blocked: query.blocked,
        verified: query.verified,
      }),
    });
  }

  override create(
    payload: UserCreatePayload,
    options?: UserWriteOptions,
  ): Observable<User | undefined>;
  override create(payload: Partial<User> | FormData): Observable<User | undefined>;
  override create(
    payload: UserCreatePayload | Partial<User> | FormData,
    options: UserWriteOptions = {},
  ): Observable<User | undefined> {
    if (isFormData(payload)) {
      return this.api.post<User>(this.resourcePath, payload, options);
    }

    const requestBody = toRequestBody(toCreateRequestPayload(payload));
    return this.api.post<User>(this.resourcePath, requestBody, options);
  }

  override update(
    id: number,
    payload: UserUpdatePayload,
    options?: UserWriteOptions,
  ): Observable<User | undefined>;
  override update(id: number, payload: Partial<User>): Observable<User | undefined>;
  override update(
    id: number,
    payload: UserUpdatePayload | Partial<User>,
    options: UserWriteOptions = {},
  ): Observable<User | undefined> {
    const { name, is_active, blocked, image } = payload as Partial<UserUpdatePayload>;
    const requestBody = toRequestBody({ name, is_active, blocked, image });
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<User>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** Reverses a shopper self-delete (`deleted_by_user_at`), gated by `users.update`. */
  restoreAccount(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/restore-account`);
  }

  invite(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/invite`);
  }

  closure(id: number): Observable<CustomerClosure | undefined> {
    return this.api.get<CustomerClosure>(`${this.resourcePath}/${id}/closure`);
  }

  eraseAccount(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/erase`, { confirm: true });
  }

  previewDuplicateCase(
    first: number,
    second: number,
  ): Observable<DuplicateCustomerCase | undefined> {
    return this.api.post<DuplicateCustomerCase>(`${this.resourcePath}/duplicate-cases/preview`, {
      first_customer_id: first,
      second_customer_id: second,
    });
  }

  resolveDuplicateCase(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/duplicate-cases/${id}/resolve`, {
      confirm: true,
    });
  }

  /**
   * The export carries the current list filters so the file matches the
   * screen. `exportFilters()` forwards `$request->all()` straight into
   * `UserFilter`, so the params must be filter-method names (`blocked`,
   * `tenantId`, …) — paging and sort params are deliberately omitted.
   */
  override startExport(query: UserListQuery = {}): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toUserExportRecord(query));
  }
}

const USER_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'];

function toUserQueryRecord(query: UserListQuery): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    tenantId: query.tenantId,
    customerTenantId: query.customerTenantId,
    userGroupId: query.userGroupId,
    blocked: query.blocked,
    verified: query.verified,
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function toUserExportRecord(query: UserListQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    tenantId: query.tenantId,
    customerTenantId: query.customerTenantId,
    blocked: query.blocked,
    verified: query.verified,
  };
}

function allowedSort(sort: UserListQuery['sort']): UserListQuery['sort'] | undefined {
  return sort && USER_SORTABLE_COLUMNS.includes(sort.field) ? sort : undefined;
}

/**
 * Create: a blank `username` is omitted entirely so `UserObserver::creating()`
 * generates one server-side — an empty string would persist as-is.
 */
function toCreateRequestPayload(
  payload: UserCreatePayload | Partial<User>,
): UserCreatePayload | Partial<User> {
  const { username, ...rest } = payload as UserCreatePayload;
  const trimmedUsername = typeof username === 'string' ? username.trim() : undefined;

  return trimmedUsername ? { ...rest, username: trimmedUsername } : rest;
}
