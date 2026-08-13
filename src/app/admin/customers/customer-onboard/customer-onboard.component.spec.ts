import { describe, it, expect } from 'vitest';
import { FormBuilder } from '@angular/forms';
import { CustomerOnboardComponent } from './customer-onboard.component';
import { of } from 'rxjs';

describe('CustomerOnboardComponent', () => {
  it('creates the component', () => {
    const service = { getDisclaimerConfig: () => of({ disclaimerRequiredForPhysicalVisit: true, tabletSignatureEnabled: true, emailConfirmationEnabled: true }) };
    const component = new CustomerOnboardComponent(new FormBuilder(), service as any, undefined as any, undefined as any, { detectChanges: () => undefined } as any);
    expect(component).toBeTruthy();
    expect(component.kids.length).toBe(1);
    expect(component.visitPurpose).toBe('COMPLIMENTARY_TRIAL');
  });

  it('requires verified consent for physical visits but not registration-only', () => {
    const service = { getDisclaimerConfig: () => of({ disclaimerRequiredForPhysicalVisit: true, tabletSignatureEnabled: true, emailConfirmationEnabled: true }) };
    const component = new CustomerOnboardComponent(new FormBuilder(), service as any, undefined as any, undefined as any, { detectChanges: () => undefined } as any);
    expect(component.requiresDisclaimer()).toBe(true);
    component.form.controls['visitPurpose'].setValue('REGISTRATION_ONLY');
    expect(component.requiresDisclaimer()).toBe(false);
  });
});
