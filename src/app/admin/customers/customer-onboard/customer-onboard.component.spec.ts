import { describe, it, expect } from 'vitest';
import { FormBuilder } from '@angular/forms';
import { CustomerOnboardComponent } from './customer-onboard.component';
import { of } from 'rxjs';

function createComponent(config = { disclaimerRequiredForPhysicalVisit: true, tabletSignatureEnabled: true, emailConfirmationEnabled: true, configurationReady: true }) {
  const service = { getDisclaimerConfig: () => of(config) };
  const sanitizer = { bypassSecurityTrustHtml: (value: string) => value };
  return new CustomerOnboardComponent(new FormBuilder(), service as any, undefined as any, { error: () => undefined } as any, { detectChanges: () => undefined } as any, sanitizer as any);
}

describe('CustomerOnboardComponent', () => {
  it('creates the component', () => {
    const component = createComponent();
    expect(component).toBeTruthy();
    expect(component.kids.length).toBe(1);
    expect(component.visitPurpose).toBe('COMPLIMENTARY_TRIAL');
  });

  it('requires verified consent for physical visits but not registration-only', () => {
    const component = createComponent();
    expect(component.requiresDisclaimer()).toBe(true);
    component.form.controls['visitPurpose'].setValue('REGISTRATION_ONLY');
    expect(component.requiresDisclaimer()).toBe(false);
  });

  it('skips the disclaimer step when the branch has turned the feature off', () => {
    const component = createComponent({ disclaimerRequiredForPhysicalVisit: false, tabletSignatureEnabled: true, emailConfirmationEnabled: false, configurationReady: false });
    expect(component.requiresDisclaimer()).toBe(false);
  });

  it('enables the sign action after guardian and child details are entered', () => {
    const component = createComponent({ disclaimerRequiredForPhysicalVisit: true, tabletSignatureEnabled: true, emailConfirmationEnabled: false, configurationReady: false });
    expect(component.canPrepareDisclaimer()).toBe(false);
    component.form.patchValue({ parentName: 'Asha', phoneNumber: '9876543210' });
    component.kids.at(0).patchValue({ kidName: 'Riya', dob: '2020-01-01', gender: 'Female' });
    expect(component.canPrepareDisclaimer()).toBe(true);
  });
});
