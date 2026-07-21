import { describe, it, expect } from 'vitest';
import { FormBuilder } from '@angular/forms';
import { CustomerOnboardComponent } from './customer-onboard.component';

describe('CustomerOnboardComponent', () => {
  it('creates the component', () => {
    const component = new CustomerOnboardComponent(new FormBuilder(), undefined as any, undefined as any, undefined as any);
    expect(component).toBeTruthy();
    expect(component.kids.length).toBe(1);
    expect(component.visitPurpose).toBe('COMPLIMENTARY_TRIAL');
  });
});
