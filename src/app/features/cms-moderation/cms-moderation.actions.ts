import { signal } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

/** Which of the three resources is being taken down; picks the dialog copy. */
export type CmsModerationResource = 'page' | 'menu' | 'block';

export interface CmsModerationTarget {
  id: number;
  /** Whatever identifies the record to a human: title, name, or key. */
  label: string | null;
}

export interface CmsModerationOutcome {
  /**
   * **Always a re-fetch**, never a local state flip.
   *
   * All three moderate endpoints answer with `messageResponse(...)` and no
   * `data` (`CmsPageController.php:104-108`, `ContentBlockController.php:99-103`,
   * `NavigationMenuController.php:110-114`), so the new `status`/`is_active`
   * cannot be learned from the response. Worse, the menu/block path is a
   * non-atomic read-then-toggle (`NavigationMenuController.php:106-108` over
   * `NavigationMenuService.php:132`), so under concurrency the optimistic value
   * could be wrong in the one direction that matters — content the operator
   * believes is down but is not. The server's next read is the only truth.
   */
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Three separate dialog bodies, because `/moderate` does three different
 * things (cms-moderation.md Constraint 1):
 *
 * | Resource | Effect                              | Backend                                                        |
 * |----------|-------------------------------------|----------------------------------------------------------------|
 * | Page     | forces `status` → `3` (archived)    | `CmsPageService::moderateArchive()` → `force: true` (`:138-141`) |
 * | Menu     | forces `is_active` → `0`            | `if ($menu->is_active) toggleIsActive()` (`:104-108`)            |
 * | Block    | forces `is_active` → `0`            | `if ($block->is_active) toggleIsActive()` (`:93-97`)             |
 *
 * All three bodies must say the action is **one-way on this surface**: the
 * admin guard has no un-moderate, no restore and no re-publish route, and
 * recovery is the tenant's job on `tenant-api` (`CmsPageStatus.php:34-39`).
 * A shared "are you sure?" would hide both the difference in effect and the
 * absence of an undo, so the copy is per resource.
 */
const MODERATE_DIALOGS: Readonly<Record<CmsModerationResource, ConfirmDialogData>> = {
  page: {
    title: 'cms.pages.moderate.title',
    body: 'cms.pages.moderate.prompt',
    confirmLabel: 'cms.pages.actions.moderate',
    destructive: true,
  },
  menu: {
    title: 'cms.menus.moderate.title',
    body: 'cms.menus.moderate.prompt',
    confirmLabel: 'cms.menus.actions.moderate',
    destructive: true,
  },
  block: {
    title: 'cms.blocks.moderate.title',
    body: 'cms.blocks.moderate.prompt',
    confirmLabel: 'cms.blocks.actions.moderate',
    destructive: true,
  },
};

const MODERATE_SUCCESS: Readonly<Record<CmsModerationResource, string>> = {
  page: 'cms.pages.moderate.success',
  menu: 'cms.menus.moderate.success',
  block: 'cms.blocks.moderate.success',
};

/**
 * The confirm → moderate → toast → **re-fetch** pipeline shared by the six CMS
 * moderation screens.
 *
 * A confirm dialog is mandatory here and is marked `destructive`: the action
 * takes tenant content off the public storefront and cannot be reversed from
 * this application.
 *
 * `moderatingId` guards the in-flight window so a double click cannot fire two
 * requests. Both calls would in fact be harmless — the page path is idempotent
 * by `force: true` plus an already-archived short-circuit
 * (`CmsPageService.php:110-114`), and the menu/block paths by their `if`
 * pre-check — but two toasts and two reloads for one intent is still wrong.
 */
export function createCmsModerationAction(moderate: (id: number) => Observable<unknown>) {
  const confirm = createConfirmAction();
  const moderatingId = signal<number | null>(null);

  return {
    moderatingId: moderatingId.asReadonly(),

    confirmModerate(
      resource: CmsModerationResource,
      target: CmsModerationTarget,
      outcome: CmsModerationOutcome,
    ): void {
      if (moderatingId() !== null) {
        return;
      }

      const data: ConfirmDialogData = {
        ...MODERATE_DIALOGS[resource],
        bodyParams: { name: target.label ?? `#${target.id}` },
      };

      confirm.run(
        data,
        // The guard is raised *inside* the action factory, which `run` invokes
        // only after the dialog resolves to `true`. Raising it before opening
        // the dialog would strand it set forever on a cancel, since `run`
        // reports nothing back on the dismissed path.
        () => {
          moderatingId.set(target.id);
          return moderate(target.id);
        },
        {
          success: MODERATE_SUCCESS[resource],
          onSuccess: () => {
            moderatingId.set(null);
            outcome.onSuccess();
          },
          onError: (error) => {
            moderatingId.set(null);
            return outcome.onError?.(error);
          },
        },
      );
    },
  };
}
