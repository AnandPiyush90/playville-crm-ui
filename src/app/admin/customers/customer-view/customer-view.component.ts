import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CustomerService, CustomerDto, CreateKidRequest, CustomerEntitlement, DisclaimerView, KidDto } from '../../../customer.service';
import { ToastService } from '../../../toast/toast.service';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage, controlError } from '../../../shared/form-validation';

@Component({
  selector: 'app-customer-view',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './customer-view.component.html',
  styleUrls: ['./customer-view.component.scss'],
})
export class CustomerViewComponent implements OnInit {
  customer?: CustomerDto;
  loading = false;
  entitlementsLoading = false;
  error = '';
  entitlements: CustomerEntitlement[] = [];
  acceptances: DisclaimerView[] = [];
  kidForm: FormGroup;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private svc: CustomerService,
    private toast: ToastService,
    private fb: FormBuilder
  ) {
    this.kidForm = this.fb.group({
      kidName: ['', Validators.required],
      dob: ['', Validators.required],
      gender: ['Male', Validators.required],
      specialNotes: [''],
    });
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.error = 'Invalid customer ID.';
      return;
    }
    this.loadCustomer(id);
  }

  loadCustomer(id: number) {
    this.loading = true;
    this.svc.getCustomerById(id).subscribe({
      next: (customer: CustomerDto) => {
        this.customer = customer;
        this.loading = false;
        this.loadEntitlements(customer.id);
        this.loadAcceptances(customer.id);
      },
      error: (err: any) => {
        this.loading = false;
        this.error = err?.message || 'Could not load customer.';
      },
    });
  }

  addKid() {
    if (!this.customer || this.kidForm.invalid) {
      this.kidForm.markAllAsTouched();
      return;
    }
    const payload = this.kidForm.getRawValue() as CreateKidRequest;
    this.svc.addKid(this.customer.id, payload).subscribe({
      next: (kid: KidDto) => {
        this.toast.success('Kid added successfully');
        this.customer?.kids?.push(kid);
        this.kidForm.reset({ gender: 'Male' });
      },
      error: (err: any) => {
        this.toast.error(apiErrorMessage(err, 'Failed to add kid'));
      },
    });
  }

  kidFieldError(name: string, label: string): string {
    return controlError(this.kidForm.get(name), label);
  }

  edit() {
    if (this.customer) {
      this.router.navigate(['/admin/customers', this.customer.id, 'edit']);
    }
  }

  private loadEntitlements(customerId: number) {
    this.entitlementsLoading = true;
    this.svc.getCustomerEntitlements(customerId, 'ACTIVE').subscribe({
      next: (entitlements) => {
        this.entitlements = Array.isArray(entitlements) ? entitlements : [];
        this.entitlementsLoading = false;
      },
      error: () => {
        // The entitlement APIs are additive and may not be deployed during the transition.
        this.entitlements = [];
        this.entitlementsLoading = false;
      },
    });
  }

  private loadAcceptances(customerId: number) {
    this.svc.listDisclaimerAcceptances(customerId).subscribe({
      next: (rows) => { this.acceptances = Array.isArray(rows) ? rows : []; },
      error: () => { this.acceptances = []; },
    });
  }

  lifecycleLabel() {
    return (this.customer?.lifecycleStatus || 'REGISTERED').replace(/_/g, ' ');
  }

  entitlementLabel(entitlement: CustomerEntitlement) {
    return entitlement.type.replace(/_/g, ' ');
  }

  purchasePackage() {
    if (this.customer) {
      this.router.navigate(['/admin/purchases'], { queryParams: { customerId: this.customer.id } });
    }
  }

  checkin() {
    if (this.customer) {
      this.router.navigate(['/admin/checkin'], { queryParams: { customerId: this.customer.id } });
    }
  }
}
