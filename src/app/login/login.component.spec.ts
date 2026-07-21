import { FormBuilder } from '@angular/forms';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  it('creates', () => {
    const comp = new LoginComponent(new FormBuilder(), undefined as any, undefined as any, { error: () => undefined } as any);
    expect(comp).toBeTruthy();
  });
});
