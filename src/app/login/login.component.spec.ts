import { FormBuilder } from '@angular/forms';
import { of } from 'rxjs';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  it('creates', () => {
    const auth = { login: jasmine.createSpy('login').and.returnValue(of({ token: 'abc' })), requestPasswordReset: jasmine.createSpy('requestPasswordReset').and.returnValue(of({ message: 'sent' })) };
    const comp = new LoginComponent(new FormBuilder(), auth as any, undefined as any, { error: () => undefined } as any, { detectChanges: () => undefined } as any);
    expect(comp).toBeTruthy();
  });

  it('requests a password reset for a registered email', () => {
    const auth = {
      login: jasmine.createSpy('login').and.returnValue(of({ token: 'abc' })),
      requestPasswordReset: jasmine.createSpy('requestPasswordReset').and.returnValue(of({ message: 'sent' })),
    };
    const comp = new LoginComponent(new FormBuilder(), auth as any, undefined as any, { error: () => undefined } as any, { detectChanges: () => undefined } as any);

    comp.toggleForgotPassword();
    comp.form.get('forgotPasswordEmail')?.setValue('user@example.com');
    comp.submitForgotPassword();

    expect(auth.requestPasswordReset).toHaveBeenCalledWith('user@example.com');
    expect(comp.forgotPasswordSuccess).toBeTrue();
  });
});
