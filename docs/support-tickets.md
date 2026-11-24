# Support ticket detail

Admins open a ticket from **Support → Support tickets**. The subject, store, requester, status, and priority identify the record above the Overview tab.

## Conversation and case details

Versioned tickets show the original request, public replies, and internal notes in one conversation. A legacy response appears in the timeline when the API has no public reply. The case panel lists the ticket ID, assignment, and available case facts. Ticket actions sit beside the conversation on wide screens and follow it on narrow screens. Tickets from older API responses still use the inline moderation form.

The layout replaces the separate report and reply cards and consolidates the duplicated assignment field. It uses the Tagus detail header, Overview tab, entity cards, status chips, and action buttons with CartJoin theme tokens. The labels, layout direction, and field alignment follow the dashboard language and theme.

## Adding attachments

In the composer, drop files onto the upload area or activate it to open the file picker. Each message can contain up to five JPG, JPEG, PNG, WebP, or PDF files at 5 MB each. The selected files appear under the drop zone and can be removed before sending. A reply or note needs message text. The composer shows who can see the message and uses the ticket's available visibility options.

The shared `app-file-dropzone` emits the files in a single batch for either input method. The ticket workflow validates the batch and submits the accepted files with the message to `POST /api/admin/v1/support-tickets/{id}/messages`.

```html
<app-file-dropzone
  [label]="uploadLabel"
  [hint]="uploadHint"
  [accept]="acceptedExtensions"
  [disabled]="busy"
  (filesAdded)="queueFiles($event)"
/>
```

## Verification

Angular type and template checks and Sass compilation cover the implementation. The English and Arabic catalogues include the composer, attachment errors, and timeline labels. Regression specs cover picker and drop behavior, attachment validation, the legacy layout, and timeline ordering. Browser verification and runtime test execution remain outstanding.
