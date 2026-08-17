import { HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';

import { ApiClient } from './api-client.service';
import { QueryParamValue, toQueryParams } from './query-params.util';
import { Paginated } from '@core/models/paginated.model';

export abstract class CrudApiService<
  TResource extends object,
  TId extends string | number = number,
  TListResource extends object = TResource,
> {
  protected constructor(
    protected readonly api: ApiClient,
    protected readonly resourcePath: string,
  ) {}

  list(
    filters: Record<string, QueryParamValue> = {},
  ): Observable<Paginated<TListResource> | undefined> {
    return this.api.get<Paginated<TListResource>>(this.resourcePath, {
      params: toQueryParams(filters),
    });
  }

  show(id: TId): Observable<TResource | undefined> {
    return this.api.get<TResource>(`${this.resourcePath}/${id}`);
  }

  create(payload: Partial<TResource> | FormData): Observable<TResource | undefined> {
    return this.api.post<TResource>(this.resourcePath, payload);
  }

  update(id: TId, payload: Partial<TResource>): Observable<TResource | undefined> {
    return this.api.put<TResource>(`${this.resourcePath}/${id}`, payload);
  }

  updateMultipart(
    id: TId,
    formData: FormData,
    options: { context?: HttpContext } = {},
  ): Observable<TResource | undefined> {
    formData.set('_method', 'PUT');
    return this.api.post<TResource>(`${this.resourcePath}/${id}`, formData, options);
  }

  destroy(id: TId): Observable<void | undefined> {
    return this.api.delete<void>(`${this.resourcePath}/${id}`);
  }
}
