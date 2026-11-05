import { TestBed } from '@angular/core/testing';
import { UserInfoComponent } from './user-info.component';

describe('UserInfoComponent', () => {
  it('isolates bilingual names and subtitles without changing their visible content', () => {
    const fixture = TestBed.createComponent(UserInfoComponent);
    fixture.componentRef.setInput('name', '???? Smith');
    fixture.componentRef.setInput('subtitle', 'layla@example.com');
    fixture.detectChanges();
    const values = fixture.nativeElement.querySelectorAll('bdi[dir="auto"]');
    expect(values.length).toBe(2);
    expect(values[0].textContent).toBe('???? Smith');
    expect(values[1].textContent).toBe('layla@example.com');
    expect(fixture.nativeElement.querySelector('.user-info__initials')).not.toBeNull();
  });
});
