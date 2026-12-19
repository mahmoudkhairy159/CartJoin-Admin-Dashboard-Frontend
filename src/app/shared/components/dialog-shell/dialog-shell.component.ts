import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MenuDialogFocusService } from '@core/a11y/menu-dialog-focus.service';
import { TranslatePipe } from '@ngx-translate/core';

/** Tagus title/body/action anatomy; projected forms retain their own submit boundary. */
@Component({
  selector: 'app-dialog-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogTitle, MatProgressSpinnerModule, TranslatePipe],
  host: {
    class: 'app-dialog-shell app-dialog',
    '[attr.data-size]': 'size()',
    '[attr.data-tone]': 'tone()',
    '[attr.aria-busy]': 'busy()',
  },
  template: `
    <header class="app-dialog-shell__header">
      @if (icon()) {
        <i [class]="icon()" aria-hidden="true"></i>
      }
      <div class="app-dialog-shell__heading">
        <h2 mat-dialog-title>{{ title() }}</h2>
        @if (subtitle()) {
          <p [id]="descriptionId">{{ subtitle() }}</p>
        }
      </div>
      <button
        type="button"
        class="close-btn app-dialog-shell__close"
        [attr.aria-label]="closeLabel() | translate"
        [disabled]="busy()"
        (click)="requestClose()"
      >
        <i class="ri-close-fill" aria-hidden="true"></i>
      </button>
    </header>
    @if (busy()) {
      <div class="app-dialog-shell__progress" role="status">
        <mat-spinner diameter="18" aria-hidden="true" />
        <span>{{ 'loading.skeleton' | translate }}</span>
      </div>
    }
    <ng-content />
  `,
})
export class DialogShellComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly icon = input('');
  readonly closeLabel = input('dialog.close');
  readonly size = input<'sm' | 'md' | 'lg' | 'fullscreen-on-mobile'>('md');
  readonly tone = input<'default' | 'danger' | 'warning'>('default');
  readonly busy = input(false);
  readonly dirty = input(false);
  readonly closeRequested = output<void>();
  readonly descriptionId = `app-dialog-description-${nextId++}`;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ref = inject(MatDialogRef, { optional: true });
  private readonly originallyDisabled = this.ref?.disableClose ?? false;

  constructor() {
    this.restoreMenuTrigger();
    effect(() => {
      if (this.ref) this.ref.disableClose = this.originallyDisabled || this.busy() || this.dirty();
    });
    // Material still owns trapping/restoring focus. After its opening transition,
    // focus the useful first field (or the safe cancellation action), not the X.
    this.ref
      ?.afterOpened?.()
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.focusInitial());
    this.ref
      ?.keydownEvents?.()
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        // Dialogs opened with disableClose keep Esc inert, as before the shell.
        if (event.key === 'Escape' && !this.originallyDisabled && this.dirty() && !this.busy()) {
          event.preventDefault();
          this.requestClose();
        }
      });
    afterNextRender(() => {
      const container = this.host.nativeElement.closest('[role="dialog"], [role="alertdialog"]');
      if (container && this.tone() === 'danger') container.setAttribute('role', 'alertdialog');
      if (container && this.subtitle())
        container.setAttribute('aria-describedby', this.descriptionId);
      else if (container) {
        // Describe the short introductory copy, never flatten a rich table/form
        // into one long screen-reader announcement.
        const intro = this.host.nativeElement.querySelector<HTMLElement>(
          '[mat-dialog-content] > p, mat-dialog-content > p',
        );
        if (intro) {
          if (!intro.id) intro.id = this.descriptionId;
          container.setAttribute('aria-describedby', intro.id);
        }
      }
    });
  }

  requestClose(): void {
    if (!this.busy()) this.closeRequested.emit();
  }

  private restoreMenuTrigger(): void {
    const document = this.host.nativeElement.ownerDocument;
    const menuId = document.activeElement?.closest<HTMLElement>('.mat-mdc-menu-panel')?.id;
    const captured = inject(MenuDialogFocusService).takeOpener();

    // Material remembers the focused menu item, which is removed when the menu closes.
    const trigger =
      captured ??
      (menuId ? document.querySelector<HTMLElement>(`[aria-controls="${menuId}"]`) : null);
    if (!trigger) return;

    this.ref?.afterClosed?.().subscribe(() => {
      if (trigger.isConnected && document.activeElement === document.body) {
        trigger.focus({ preventScroll: true });
      }
    });
  }

  private focusInitial(): void {
    const host = this.host.nativeElement;
    const cancel = host.querySelector<HTMLElement>(
      'mat-dialog-actions button.gray, [mat-dialog-actions] button.gray',
    );
    const field = host.querySelector<HTMLElement>(
      'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), mat-select:not([aria-disabled="true"])',
    );
    const target = this.tone() === 'danger' ? cancel : field;
    (target ?? cancel ?? host.querySelector<HTMLElement>('.close-btn'))?.focus();
  }
}

let nextId = 0;
