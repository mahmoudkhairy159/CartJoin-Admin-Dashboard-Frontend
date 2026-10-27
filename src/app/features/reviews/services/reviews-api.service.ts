import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Review } from '@domain/models/review.model';
import { ReviewListQuery } from '../models/review-filters.model';
import { reviewListParams } from './review-query.util';

/**
 * `Modules/Review/routes/admin-api.php:17-21` — the **entire** platform-admin
 * surface of the Review module:
 *
 * ```php
 * Route::get('reviews',            [ReviewController::class, 'index']);
 * Route::get('reviews/{review}',   [ReviewController::class, 'show']);
 * Route::delete('reviews/{review}',[ReviewController::class, 'destroy']);
 * ```
 *
 * Three routes. Every other member inherited from `CrudApiService` —
 * `create`, `update`, `updateMultipart`, `toggleActive`, `listDropdown`, and
 * both export/import families — is unreachable here and must never be called.
 * `destroy()` in particular is overridden below because the backend's DELETE
 * does not mean what the base class assumes.
 */
@Injectable({ providedIn: 'root' })
export class ReviewsApiService extends CrudApiService<Review> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'reviews');
  }

  listRecords(query: ReviewListQuery = {}): Observable<Paginated<Review> | undefined> {
    return this.list(reviewListParams(query));
  }

  /**
   * **`DELETE /reviews/{review}` is a hide, not a delete.**
   *
   * `Admin\ReviewController::destroy()` (`ReviewController.php:69-83`) resolves
   * the row, calls `ReviewModerationService::hide()` — which is
   * `transition($review, ReviewStatus::HIDDEN, approved: false)`
   * (`ReviewModerationService.php:45-48`) — and then returns
   * `successResponse(new ReviewResource($hidden), …)`. That is **200 with the
   * updated resource body**, not `204 No Content`, and the underlying row is
   * never removed.
   *
   * Two consequences this signature exists to enforce:
   *
   * 1. The return type is `Review`, not `void`, so callers can update the row
   *    in place from the authoritative server state instead of guessing that
   *    the new status is `HIDDEN`.
   * 2. The base class's `destroy()` — typed `Observable<void>` and named for a
   *    deletion that does not happen — is deliberately shadowed. Calling it
   *    would work over the wire but would throw the response body away and
   *    invite a caller to splice the row out of the list.
   *
   * An unknown id is a 404 (`findGlobal` + `abort(404, …)`,
   * `ReviewController.php:71-75`) and must be surfaced as "not found", never as
   * a session error (CLAUDE.md hard rule 3).
   *
   * There is no request body: the route has no FormRequest and the schema has
   * no reason column (`ReviewModerationService.php:79-83`), so the audit trail
   * is the permission gate itself.
   */
  hide(id: number): Observable<Review | undefined> {
    return this.api.delete<Review>(`${this.resourcePath}/${id}`);
  }
}
