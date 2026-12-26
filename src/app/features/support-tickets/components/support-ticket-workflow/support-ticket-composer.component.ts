import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { SupportTicketVisibility } from '@domain/enums/support-ticket-visibility';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { FileDropzoneComponent } from '@shared/components/file-dropzone/file-dropzone.component';

@Component({
  selector: 'app-support-ticket-composer',
  imports: [ActionButtonComponent, FileDropzoneComponent, FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './support-ticket-composer.component.html',
  styleUrl: './support-ticket-composer.component.scss',
})
export class SupportTicketComposerComponent {
  readonly locked = input.required<boolean>();
  readonly isOpen = input.required<boolean>();
  readonly visibility = model.required<SupportTicketVisibility>();
  readonly draft = model.required<string>();
  readonly accept = input.required<string>();
  readonly files = input.required<readonly File[]>();
  readonly attachmentError = input<string | null>(null);
  readonly filesAdded = output<readonly File[]>();
  readonly fileRemoved = output<number>();
  readonly send = output<void>();

  readonly visibilities = SupportTicketVisibility;
  readonly composingNote = computed(() => this.visibility() === SupportTicketVisibility.INTERNAL);
}
