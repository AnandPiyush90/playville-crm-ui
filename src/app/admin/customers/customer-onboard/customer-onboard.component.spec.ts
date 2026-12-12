import { describe, it, expect, vi } from 'vitest';
import { FormBuilder } from '@angular/forms';
import { CustomerOnboardComponent } from './customer-onboard.component';
import { of, Subject } from 'rxjs';
import { DisclaimerView } from '../../../customer.service';

// The dialog sizes its signature canvas on the next frame; not every test environment provides one.
if (typeof globalThis.requestAnimationFrame === 'undefined') vi.stubGlobal('requestAnimationFrame', () => 0);

const READY = { disclaimerRequiredForPhysicalVisit: true, tabletSignatureEnabled: true, emailConfirmationEnabled: true, configurationReady: true };
const ACTIVE: DisclaimerView = { id: 5, status: 'PUBLISHED', title: 'PlayVille Guardian Disclaimer', contentHtml: '<p>Play safely.</p>' };

function createComponent(config = READY, overrides: Record<string, unknown> = {}) {
  const service = {
    getDisclaimerConfig: vi.fn(() => of(config)),
    getActiveDisclaimer: vi.fn(() => of(ACTIVE)),
    startTabletSigning: vi.fn(() => new Subject<DisclaimerView>()),
    ...overrides,
  };
  const sanitizer = { bypassSecurityTrustHtml: (value: string) => value };
  const toast = { error: vi.fn(), success: vi.fn() };
  const component = new CustomerOnboardComponent(new FormBuilder(), service as any, undefined as any, toast as any, sanitizer as any);
  return { component, service, toast };
}

function fillGuardianAndChild(component: CustomerOnboardComponent) {
  component.form.patchValue({ parentName: 'Asha', phoneNumber: '9876543210' });
  component.kids.at(0).patchValue({ kidName: 'Riya', dob: '2020-01-01', gender: 'Female' });
}

describe('CustomerOnboardComponent', () => {
  it('creates the component', () => {
    const { component } = createComponent();
    expect(component).toBeTruthy();
    expect(component.kids.length).toBe(1);
    expect(component.visitPurpose).toBe('COMPLIMENTARY_TRIAL');
  });

  it('requires verified consent for physical visits but not registration-only', () => {
    const { component } = createComponent();
    expect(component.requiresDisclaimer()).toBe(true);
    component.form.controls['visitPurpose'].setValue('REGISTRATION_ONLY');
    expect(component.requiresDisclaimer()).toBe(false);
  });

  it('skips the disclaimer step when the branch has turned the feature off', () => {
    const { component } = createComponent({ disclaimerRequiredForPhysicalVisit: false, tabletSignatureEnabled: true, emailConfirmationEnabled: false, configurationReady: false });
    expect(component.requiresDisclaimer()).toBe(false);
  });

  it('enables the sign action after guardian and child details are entered', () => {
    const { component } = createComponent({ disclaimerRequiredForPhysicalVisit: true, tabletSignatureEnabled: true, emailConfirmationEnabled: false, configurationReady: false });
    expect(component.canPrepareDisclaimer()).toBe(false);
    fillGuardianAndChild(component);
    expect(component.canPrepareDisclaimer()).toBe(true);
  });

  it('preloads the active disclaimer text with the page', () => {
    const { component, service } = createComponent();
    expect(service.getActiveDisclaimer).toHaveBeenCalledTimes(1);
    expect(component.activeDisclaimer?.title).toBe('PlayVille Guardian Disclaimer');
  });

  it('opens the signing dialog immediately and only enables signing once the request exists', () => {
    const response = new Subject<DisclaimerView>();
    const { component, service } = createComponent(READY, { startTabletSigning: vi.fn(() => response) });
    fillGuardianAndChild(component);

    component.prepareDisclaimer('TABLET');

    // Visible straight away with the preloaded text; no extra settings round trip.
    expect(component.signingOpen).toBe(true);
    expect(component.signingPreparing).toBe(true);
    expect(component.disclaimerHtml).toBe('<p>Play safely.</p>');
    expect(service.getDisclaimerConfig).toHaveBeenCalledTimes(1);
    expect(service.startTabletSigning).toHaveBeenCalledTimes(1);

    response.next({ ...ACTIVE, id: 77, draftId: 41, status: 'CREATED' });
    expect(component.signingPreparing).toBe(false);
    expect(component.disclaimerRequest?.id).toBe(77);
    expect(component.disclaimerDraftId).toBe(41);
  });

  it('ignores a late response after the dialog was cancelled', () => {
    const response = new Subject<DisclaimerView>();
    const { component } = createComponent(READY, { startTabletSigning: vi.fn(() => response) });
    fillGuardianAndChild(component);

    component.prepareDisclaimer('TABLET');
    component.cancelDisclaimer();
    response.next({ ...ACTIVE, id: 77, draftId: 41, status: 'CREATED' });

    expect(component.signingOpen).toBe(false);
    expect(component.disclaimerRequest).toBeUndefined();
  });

  it('closes the dialog and reports the error when signing cannot start', () => {
    const response = new Subject<DisclaimerView>();
    const { component, toast } = createComponent(READY, { startTabletSigning: vi.fn(() => response) });
    fillGuardianAndChild(component);

    component.prepareDisclaimer('TABLET');
    response.error({ error: { message: 'Tablet signing is disabled' } });

    expect(component.signingOpen).toBe(false);
    expect(toast.error).toHaveBeenCalled();
  });
});
