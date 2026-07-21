import { KidsListComponent } from './kids-list.component';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CustomerService } from '../../../customer.service';
import { ToastService } from '../../../toast/toast.service';
import { CrmStoreFacade } from '../../state/crm-store.facade';

describe('KidsListComponent', () => {
  it('creates', () => {
    TestBed.configureTestingModule({
      imports: [KidsListComponent],
      providers: [
        { provide: CustomerService, useValue: {} },
        { provide: ToastService, useValue: { error: () => undefined, success: () => undefined } },
        { provide: CrmStoreFacade, useValue: { customers$: of([]), loading$: () => of(false), error$: () => of(''), ensureCustomers: () => undefined } },
      ],
    });
    const comp = TestBed.createComponent(KidsListComponent).componentInstance;
    expect(comp).toBeTruthy();
  });
});
