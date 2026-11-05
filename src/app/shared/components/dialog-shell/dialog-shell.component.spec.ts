import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { DialogShellComponent } from './dialog-shell.component';

@Component({
  imports: [DialogShellComponent],
  template: `
    <app-dialog-shell
      title="Record"
      subtitle="Description"
      [tone]="tone()"
      [busy]="busy()"
      [dirty]="dirty()"
      size="fullscreen-on-mobile"
      (closeRequested)="closed.set(closed() + 1)"
    >
      <form>
        <div mat-dialog-content><input aria-label="Name" /></div>
        <div mat-dialog-actions>
          <button class="gray" type="button">Cancel</button> <button type="submit">Save</button>
        </div>
      </form>
    </app-dialog-shell>
  `,
})
class TestHost {
  readonly tone = signal<'default' | 'danger'>('default');
  readonly busy = signal(false);
  readonly dirty = signal(false);
  readonly closed = signal(0);
}

describe('DialogShellComponent', () => {
  const opened = new Subject<void>();
  const keys = new Subject<KeyboardEvent>();
  let ref: {
    disableClose: boolean;
    afterOpened: () => Subject<void>;
    keydownEvents: () => Subject<KeyboardEvent>;
  };

  beforeEach(() => {
    ref = { disableClose: false, afterOpened: () => opened, keydownEvents: () => keys };
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [provideTranslateStub(), { provide: MatDialogRef, useValue: ref }],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the form, body and submit actions within one native form', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h2')?.textContent).toContain('Record');
    expect(root.querySelector('form input')).not.toBeNull();
    expect(root.querySelector('form button[type="submit"]')).not.toBeNull();
    expect(root.querySelector('app-dialog-shell')?.getAttribute('data-size')).toBe(
      'fullscreen-on-mobile',
    );
  });

  it('blocks backdrop dismissal with unsaved changes, but leaves Escape available', () => {
    const fixture = create();
    fixture.componentInstance.dirty.set(true);
    fixture.detectChanges();
    expect(ref.disableClose).toBe(true);
    keys.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fixture.componentInstance.closed()).toBe(1);
    fixture.componentInstance.dirty.set(false);
    fixture.detectChanges();
    expect(ref.disableClose).toBe(false);
  });

  it('blocks close and Escape while submitting and announces a labelled progress state', () => {
    const fixture = create();
    fixture.componentInstance.busy.set(true);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector<HTMLButtonElement>('.close-btn')?.disabled).toBe(true);
    expect(root.querySelector('[role="status"]')?.textContent).toContain('loading.skeleton');
    keys.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fixture.componentInstance.closed()).toBe(0);
    expect(ref.disableClose).toBe(true);
  });

  it('focuses the first form field after Material opens the overlay', () => {
    const fixture = create();
    const field = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const focus = vi.spyOn(field, 'focus');
    opened.next();
    expect(focus).toHaveBeenCalledOnce();
  });

  it('focuses Cancel for a destructive operation', () => {
    const fixture = create();
    fixture.componentInstance.tone.set('danger');
    fixture.detectChanges();
    const cancel = fixture.nativeElement.querySelector('button.gray') as HTMLButtonElement;
    const focus = vi.spyOn(cancel, 'focus');
    opened.next();
    expect(focus).toHaveBeenCalledOnce();
  });

  it('forwards the close request without choosing the feature result', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement).click();
    expect(fixture.componentInstance.closed()).toBe(1);
  });
});
