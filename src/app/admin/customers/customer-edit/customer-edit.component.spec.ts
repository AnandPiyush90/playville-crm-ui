import { describe, it, expect } from 'vitest';
import { FormBuilder } from '@angular/forms';
import { CustomerEditComponent } from './customer-edit.component';

describe('CustomerEditComponent', () => {
  it('creates the component', () => {
    const component = new CustomerEditComponent(undefined as any, undefined as any, undefined as any, undefined as any, new FormBuilder(), { detectChanges: () => undefined } as any);
    expect(component).toBeTruthy();
  });
});
