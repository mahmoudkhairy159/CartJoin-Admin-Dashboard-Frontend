import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { VendorDocumentListComponent } from '@features/vendor-documents/pages/vendor-document-list/vendor-document-list.component';

@Component({
  selector: 'app-vendor-documents-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VendorDocumentListComponent],
  template: ` <app-vendor-document-list [vendorId]="vendorId()" [vendorName]="vendorName()" /> `,
})
export class VendorDocumentsTabComponent {
  readonly vendorId = input.required<number>();
  readonly vendorName = input.required<string>();
}
