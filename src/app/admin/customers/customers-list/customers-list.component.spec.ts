import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CheckinService } from '../../checkin/checkin.service';
import { CrmStoreFacade } from '../../state/crm-store.facade';
import { CustomerService } from '../../../customer.service';
import { CustomersListComponent } from './customers-list.component';

describe('CustomersListComponent', () => {
  it('initializes the component', () => {
    TestBed.configureTestingModule({
      imports: [CustomersListComponent],
      providers: [
        provideRouter([]),
        { provide: CustomerService, useValue: {} },
        { provide: CheckinService, useValue: { getActiveCheckins: () => of([]) } },
        { provide: CrmStoreFacade, useValue: { customers$: of([]), loading$: () => of(false), error$: () => of(''), ensureCustomers: () => undefined } },
      ],
    });
    const component = TestBed.createComponent(CustomersListComponent).componentInstance;
    expect(component).toBeTruthy();
  });
});
