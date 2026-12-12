import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AdminComponent } from './admin.component';

describe('AdminComponent', () => {
  it('does not cancel clicks inside the main content (checkboxes and radios must toggle)', async () => {
    TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(AdminComponent);
    fixture.componentInstance.navOpen = true;
    await fixture.whenStable();

    const main: HTMLElement = fixture.nativeElement.querySelector('main.admin-main');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    main.appendChild(checkbox);

    checkbox.click();

    expect(checkbox.checked).toBe(true);
    expect(fixture.componentInstance.navOpen).toBe(false);
  });
});
