import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Review } from '@domain/models/review.model';
import { ReviewListQuery } from '../models/review-filters.model';
import { reviewListParams } from './review-query.util';

interface ModerationPayload {
  expected_revision: number;
  reason: string;
}

@Injectable({ providedIn: 'root' })
export class ReviewsApiService extends CrudApiService<Review> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'reviews');
  }

  listRecords(query: ReviewListQuery = {}): Observable<Paginated<Review> | undefined> {
    return this.list(reviewListParams(query));
  }

  hide(id: number, payload: ModerationPayload): Observable<Review | undefined> {
    return this.api.request<Review>('DELETE', `${this.resourcePath}/${id}`, { body: payload });
  }

  restore(id: number, payload: ModerationPayload): Observable<Review | undefined> {
    return this.api.post<Review>(`${this.resourcePath}/${id}/restore`, payload);
  }
}
