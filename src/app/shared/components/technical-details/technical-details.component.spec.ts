import { TestBed } from '@angular/core/testing';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { TechnicalDetailsComponent } from './technical-details.component';

describe('TechnicalDetailsComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTranslateStub()] }));
  it('starts collapsed while retaining an isolated, copyable identifier', () => {
    const fixture = TestBed.createComponent(TechnicalDetailsComponent);
    fixture.componentRef.setInput('recordId', '00034');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('details').open).toBe(false);
    expect(fixture.nativeElement.querySelector('bdi').getAttribute('dir')).toBe('ltr');
    expect(fixture.nativeElement.querySelector('bdi').textContent).toBe('00034');
    expect(fixture.nativeElement.querySelector('app-copy-button')).not.toBeNull();
  });
  it('does not expose an empty identifier row', () => {
    const fixture = TestBed.createComponent(TechnicalDetailsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dt')).toBeNull();
  });
});
