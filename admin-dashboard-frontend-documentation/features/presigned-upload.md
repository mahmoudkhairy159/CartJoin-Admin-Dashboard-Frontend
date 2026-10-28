# Presigned upload — core infrastructure

**Build status:** implemented as reusable core infrastructure (`src/app/core/uploads/`).
**No consumer is wired, deliberately** — see [The no-consumer gap](#the-no-consumer-gap-headline-open-question),
which is the headline open question for this feature.

## Scope

`POST /api/admin/v1/presigned-upload` mints S3 `PutObject` signatures so the browser can push a
file straight at the bucket instead of streaming it through the API. This document covers the
`admin-api` surface only; `Modules/Core/App/Http/Controllers/{Tenant,Vendor,User}/PresignedUploadController.php`
belong to the other three applications.

Source read for this document (backend is the only contract — hard rule 11):

- `Modules/Core/routes/admin-api.php:64-69`
- `Modules/Core/App/Http/Controllers/Admin/PresignedUploadController.php`
- `Modules/Core/App/Http/Requests/Admin/PresignedUpload/GeneratePresignedUploadRequest.php`
- `Modules/Core/App/Http/Requests/PresignedUpload/BaseGeneratePresignedUploadRequest.php`
- `Modules/Core/App/Constants/PresignedUploadConstants.php`
- `Modules/Core/App/Services/PresignedUpload/{PresignedUploadService,ModelRegistry,FileNameSanitizer,S3ClientFactory}.php`
- `Modules/Core/App/DTOs/PresignedUpload/PresignedUrlResult.php`
- `Modules/Core/App/Models/UploadSession.php`
- `Modules/Core/config/acl.php:78-88`
- `Modules/Core/Tests/Feature/PresignedUploadAuthorizationTest.php`

Plan reference: `frontend-implementation-plan.md` §6.6 and OPEN-5.

---

## Endpoint

Base `/api/admin/v1` · Guard `admin-api` (JWT bearer) · Route `admin-api.php:64-69`

| Operation          | Method | Path                | Permission middleware | Frontend entry point                 |
| ------------------ | ------ | ------------------- | --------------------- | ------------------------------------ |
| Mint signed URL(s) | `POST` | `/presigned-upload` | `uploads.generate`    | `PresignedUploadService.upload(...)` |

There is exactly **one** route. The guard is applied twice — on the route group
(`admin-api.php:67`) and again in the controller constructor
(`PresignedUploadController.php:21`) — and the permission is applied in the constructor
(`PresignedUploadController.php:23`). `uploads.generate` is one of the generated keys
(`core/authorization/permission-keys.ts`); it is imported, never typed by hand.

### Two request shapes, one route

The controller branches on the presence of `files` (`PresignedUploadController.php:34`), and the
FormRequest makes `file_name` and `files` mutually `required_without`
(`BaseGeneratePresignedUploadRequest.php:31,52`).

```jsonc
// single
{ "upload_group_uuid": "uuid|omitted", "model": "Admin",
  "file_name": "avatar.png", "file_type": "image/png", "file_size": 1024 }

// batch  (1..10 entries)
{ "upload_group_uuid": "uuid|omitted", "model": "SupportTicket",
  "files": [ { "file_name": "a.png", "file_type": "image/png", "file_size": 10 } ] }
```

`upload_group_uuid` is `nullable|uuid`. The client **omits the key entirely** when the caller does
not supply one, rather than sending `null`; the server then mints a UUID
(`PresignedUploadService.php:29`). Passing one lets several batches land in the same group.

### Responses

Single → `data` is one `PresignedUrlResult::toArray()` (`PresignedUrlResult.php:25-52`):

```jsonc
{
  "upload_url": "https://bucket…?X-Amz-Signature=…",
  "s3_key": "temp/Admin/1/admins/<uuid>/<uuid>-avatar.png",
  "expires_at": "2026-09-05T18:10:00+00:00",
  "file_name": "avatar.png",
  "file_type": "image/png",
  "file_size_bytes": 1024,
  "upload_session_id": 7,
  "upload_group_uuid": "…",
}
```

`upload_url`, `s3_key` and `expires_at` are always present; the other five are emitted only when
non-null, so they are optional in the TypeScript type.

Batch → `data` is `{ files: PresignedUrlResult[], expires_at, count }`
(`PresignedUploadController.php:39-43`). Every URL in a batch shares one deadline
(`PresignedUploadService.php:57`).

Error responses: `400 "Invalid upload request"` for an `InvalidArgumentException` (unsupported
model reaching the service, or a file size the service rejects), `500` for anything else
(`PresignedUploadController.php:57-71`), plus the ordinary `422` from the FormRequest and `403`
from the permission middleware.

---

## Model allow-list

`GeneratePresignedUploadRequest::allowedModels()` (`:13`), verbatim and complete:

`Admin` · `User` · `Tenant` · `TenantAdmin` · `Vendor` · `VendorDocument` · `SupportTicket` · `CoreConfig`

Typed as the exported union `PresignedUploadModel`. The request further intersects this list with
`ModelRegistry::getSupportedModels()` (`BaseGeneratePresignedUploadRequest.php:76-79`), which drops
any model whose Eloquent class lacks a `FILES_DIRECTORY` constant
(`ModelRegistry.php:33-51`). That intersection is invisible from the browser, so a model on the
list can still 422 — one more reason the client gate is UX, not enforcement.

---

## Limits

From `PresignedUploadConstants.php:9-16`, mirrored in `PRESIGNED_UPLOAD_LIMITS`:

| Constant                 | Value             | Where the server enforces it                       |
| ------------------------ | ----------------- | -------------------------------------------------- |
| `URL_EXPIRATION_MINUTES` | `10`              | `PresignedUploadService.php:137`                   |
| `MAX_BATCH_SIZE`         | `10`              | `files` → `max:10` (`BaseGenerate…Request.php:49`) |
| `MAX_FILE_NAME_LENGTH`   | `255`             | `file_name` / `files.*.file_name` → `max:255`      |
| `MAX_FILE_SIZE_BYTES`    | `5 * 1024 * 1024` | `file_size` → `integer                             | min:1 | max:5242880`, and again in `PresignedUploadService::resolveFileSize()` (`:141-148`) |

The client refuses a violating file before spending a round trip and, more importantly, before
spending a 5 MB transfer. It never treats that refusal as authoritative.

### MIME types — what the code does vs. what the constants imply

`PresignedUploadConstants` declares **two** lists:

- `ALLOWED_IMAGE_MIME_TYPES` (`:21-28`) — jpeg, jpg, png, gif, svg+xml, webp
- `ALLOWED_EMERGENCY_ATTACHMENT_MIME_TYPES` (`:31-45`) — the image list minus svg, plus pdf, doc,
  docx, xls, xlsx, ppt, pptx

The names imply the second list applies to document-bearing models. **It does not.**
`ModelRegistry::getAllowedMimeTypes(?string $modelName)` (`ModelRegistry.php:75-78`) accepts a
model name, **ignores it entirely**, and unconditionally returns `ALLOWED_IMAGE_MIME_TYPES`. A
repository-wide search finds no other reference to
`ALLOWED_EMERGENCY_ATTACHMENT_MIME_TYPES` — it is dead.

Consequence, verified rather than assumed: **`VendorDocument` and `SupportTicket` cannot mint a
presigned URL for a PDF or an Office document.** `files.*.file_type` is
`Rule::in($allowedMimeTypes)` (`BaseGenerate…Request.php:62`) and `$allowedMimeTypes` is the image
list for every model.

`PRESIGNED_UPLOAD_MIME_TYPES` therefore encodes the **six image types only**. This is recorded as
a backend limitation below, not worked around on the client — sending a PDF would simply 422.

---

## Client design

Files:

| File                                                    | Contents                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| `src/app/core/uploads/presigned-upload.types.ts`        | contract types, model union, limits, MIME list, phases, error keys |
| `src/app/core/uploads/presigned-upload.service.ts`      | `PresignedUploadService` + `PresignedUploadHandle`                 |
| `src/app/core/uploads/presigned-upload.service.spec.ts` | 16 specs                                                           |

```ts
const handle = uploads.upload(files, { model: 'Admin' }, destroyRef);

handle.files(); // Signal<readonly PresignedUploadFileState[]>
handle.aggregate(); // Signal<{ total, done, failed, cancelled, expired, inFlight, settled, progress }>
handle.results(); // Signal<readonly PresignedUploadResult[]>  — no signed URL, ever
handle.error(); // Signal<ApiError | null>  — the mint call's own failure
handle.cancel(id);
handle.cancelAll();
handle.retry(id);
handle.retryFailed();
```

Signals for state, RxJS only at the HTTP boundary, zoneless-safe. Each `upload()` returns its own
handle, so two concurrent uploads never share state.

### Lifecycle

`idle → validating → minting → uploading → done`, with `error`, `cancelled` and `expired` as the
three off-ramps. `expired` is deliberately distinct from `error` because it has a specific,
different recovery.

1. **validating** — model in the allow-list, batch ≤ 10, then per file: name ≤ 255, MIME in the
   image list, `1 ≤ size ≤ 5 MB`. Failures are shaped exactly like a server 422
   (`{ statusCode: 422, message, errors: { file_type: [...] } }`) so a consumer needs one renderer,
   not two. A model or batch-size violation short-circuits before any request is issued.
2. **minting** — one `POST /presigned-upload`: single shape for one file, batch shape for more.
3. **uploading** — one `PUT` per file, `reportProgress: true` + `observe: 'events'`, progress
   0–100 per file and averaged on the aggregate.
4. **done** — the state carries a `PresignedUploadResult`.

### The storage PUT: header discipline

The backend signs a `PutObject` command with `ContentType` and `ContentLength`
(`PresignedUploadService.php:124-129`). The transfer therefore sets **`Content-Type` to the exact
`file_type` that was declared** and lets the browser derive `Content-Length` from the `File` body.
Nothing else is added, removed or reordered — any drift produces `SignatureDoesNotMatch`.

**No bearer token can reach the storage host.** `authTokenInterceptor` stamps `Authorization` only
when `isApiRequest(request)` is true, and that helper compares origin **and** path prefix against
the configured API root (`core/interceptors/api-request.ts:33-43`,
`auth-token.interceptor.ts:41-44`). A presigned URL points at the bucket, so the interceptor
short-circuits — as do the locale, loading and error interceptors, which share the gate. The
service additionally sets `SKIP_GLOBAL_LOADING` and `SKIP_FORBIDDEN_TOAST` on the request context,
so a deployment that ever proxied storage through the API origin would still keep this background
transfer out of the global progress bar and out of the 403 toast — the same treatment
`ExportJobService` gives background work. A spec asserts the mint call carries `Bearer secret` and
the storage `PUT` carries no `Authorization` at all.

### Cancellation and teardown

Each file owns a `Subject` (`takeUntil`) and its own `Subscription`; `cancel(id)` fires both, which
unsubscribes the `HttpClient` request and aborts it in flight. `cancelAll()` sweeps everything that
is not already `done`. The handle registers `destroyRef.onDestroy(() => this.cancelAll())` and every
stream is additionally piped through `takeUntilDestroyed(destroyRef)`, so destroying the owning
component aborts sockets rather than merely orphaning signals. Callers pass their component's
`DestroyRef`; the service's own root `DestroyRef` is only a default.

### Expiry

Checked twice, and **never** by refreshing a URL:

- before the transfer, `expires_at` in the past → `expired`, no `PUT` is issued at all;
- during the transfer, a `403` from the storage host → `expired`.

`retry(id)` restarts that file from validation, which issues a **new** `POST /presigned-upload` and
mints a brand-new signature. A stale signature is computed over a fixed deadline
(`PresignedUploadService.php:132`) and can only ever produce another 403, so it is never reused,
replayed or "refreshed".

### Batch partial failure

The mint is one call, but the transfers are independent. One file's 500 leaves its siblings
untouched: per-file `phase`/`error`/`result`, plus an aggregate
(`{ total, done, failed, cancelled, expired, inFlight, settled, progress }`). `results()` returns
only the files that landed.

### 422 mapping

Mint failures fan out over the files the call covered. Indexed keys (`files.0.file_type`) are
matched by **position within that request** — which is the retried subset, not the handle's full
list — and rewritten to the bare field name on that one file. Unindexed keys (`model`,
`upload_group_uuid`, `files`) apply to every file in the call. `errors` is rebuilt rather than
spread, so a sibling's field error never surfaces on the wrong file. The whole `ApiError` is also
exposed on `handle.error()`.

### The signed URL never escapes

`PresignedUploadResult` is `PresignedUrlResult::toArray()` **minus `upload_url`**. `stripUrl()`
rebuilds the object field by field rather than destructuring-and-spreading, so a future backend
field cannot ride along into a persisted payload unnoticed. The URL exists only as a local inside
the in-flight `push()` call: it is not stored in a signal, not returned, not logged. A spec asserts
the public result has no `upload_url` and that no serialisation of the handle's state contains
`X-Amz-Signature`.

---

## Tests

`src/app/core/uploads/presigned-upload.service.spec.ts` — 16 specs covering: the exact path and
verb; the generated permission key; the frozen eight-model list; single vs batch body
serialisation; `upload_group_uuid` omitted when absent and sent when supplied; model rejected
client-side with no request; oversize / over-long-name / disallowed-MIME rejection; batch over
`MAX_BATCH_SIZE`; indexed `files.0.file_type` 422 surfacing to the right file only; the storage PUT
using the signed URL with the declared `Content-Type`, `reportProgress`, `SKIP_GLOBAL_LOADING` and
**no `Authorization`**; upload progress; cancellation aborting the in-flight request; `DestroyRef`
teardown aborting it; already-expired `expires_at` skipping the PUT; storage 403 → `expired` and
retry minting a **second** `POST /presigned-upload`; batch partial failure reporting per-file
outcomes; and the public result carrying no signed URL.

Command and verbatim result:

```
$ npx ng test --filter "PresignedUploadService"

 Test Files  1 passed | 304 skipped (305)
      Tests  16 passed | 2558 skipped (2574)
   Start at  21:01:15
   Duration  33.58s
```

(`--filter` is a Vitest test-name pattern, not a path filter — filtering on `presigned` alone
matches only the one test whose title contains the word.)

Not run: `ng build` / `ng serve` (repo rule — never without an explicit request). No visual
verification was performed because there is no UI: this change ships no component.

---

## i18n

No catalogue file was edited. The strings live in
`admin-dashboard-frontend-documentation/.i18n-fragments/presigned-upload.json`
(`uploads.errors.*`, `uploads.phases.*`, `uploads.actions.*`, both locales, Arabic values all
byte-different from their English twins) and merge with
`node scripts/merge-i18n-fragments.mjs`. `--check` reports the fragment cleanly.

---

## Backend limitations

1. **Document MIME types are unreachable.** `ModelRegistry::getAllowedMimeTypes()` ignores its
   `$modelName` and always returns the image list, so `ALLOWED_EMERGENCY_ATTACHMENT_MIME_TYPES` is
   dead code and `VendorDocument` / `SupportTicket` cannot presign a PDF.
   _Suggested fix:_ switch on `$modelName` and return the attachment list for the document-bearing
   models.
2. **Unsupported model answers `400`, not `422`.** If a model passes the FormRequest but its class
   has no `FILES_DIRECTORY`, the service throws `InvalidArgumentException` and the controller maps
   it to `400 "Invalid upload request"` with an empty `errors` object
   (`PresignedUploadController.php:57-62`) — no field name for the form to bind to.
3. **`expires_at` is shared across a batch.** All ten URLs die together
   (`PresignedUploadService.php:57`). Acceptable, but a slow tenth file inherits the first file's
   clock.

## The no-consumer gap (headline open question)

**Nothing in the backend accepts a presigned key.**

`grep -rlE "upload_group_uuid|'s3_key'" Modules/ database/` matches only:
`PresignedUrlResult.php`, the four `PresignedUploadController`s, `BaseGeneratePresignedUploadRequest.php`,
`UploadSession.php`, `Modules/Core/Database/migrations/2026_06_20_298200_create_upload_sessions_table.php`,
and two Core feature tests. **No FormRequest, controller or service on any surface reads `s3_key` or
`upload_group_uuid` out of an entity payload**, and there is no promote/attach/commit endpoint that
turns an `UploadSession` into a real file. Uploaded objects sit under
`temp/<Actor>/<id>/<directory>/<group-uuid>/…` (`PresignedUploadService.php:110-118`) with an
`upload_sessions` row in `STATUS_OPEN`, and nothing ever moves them.

Every existing admin image and document field is a **verified direct-multipart contract**, not a
presigned one. So this change deliberately ships **infrastructure only**:

- no consumer is wired;
- vendor documents, support-ticket attachments and existing image fields are **not** retrofitted;
- no standalone "upload manager" admin page was invented to give the service something to do.

**Required backend work before this can be used:** either (a) accept `s3_key` /
`upload_group_uuid` in the relevant `Store*`/`Update*` FormRequests and have the service move the
object out of `temp/` and close the `UploadSession`, or (b) add an explicit
`POST /presigned-upload/{session}/commit`. Until one of those exists, presigned upload is a
capability the platform mints and then discards. Track alongside plan §14 OPEN-5.
