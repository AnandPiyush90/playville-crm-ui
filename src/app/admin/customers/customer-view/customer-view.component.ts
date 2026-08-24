import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CustomerService, CustomerDto, CreateKidRequest, CustomerEntitlement, DisclaimerView, KidDto } from '../../../customer.service';
import { ToastService } from '../../../toast/toast.service';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { apiErrorMessage, controlError } from '../../../shared/form-validation';
import { NativeToggleDirective } from '../../../shared/native-toggle.directive';

@Component({
  selector: 'app-customer-view',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, NativeToggleDirective],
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
    private fb: FormBuilder,
    private cdr: ChangeDetectorRef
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
      this.cdr.detectChanges();
      return;
    }
    this.loadCustomer(id);
  }

  loadCustomer(id: number) {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();
    this.svc
      .getCustomerById(id)
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (customer: CustomerDto) => {
          if (!customer?.id) {
            this.customer = undefined;
            this.error = 'Customer data was empty. Refresh and try again.';
            return;
          }
          this.customer = customer;
          this.loadEntitlements(customer.id);
          this.loadAcceptances(customer.id);
        },
        error: (err: unknown) => {
          this.customer = undefined;
          this.error = apiErrorMessage(err, 'Could not load customer.');
        },
      });
  }

  addKid() {
    if (!this.customer || this.kidForm.invalid) {
      this.kidForm.markAllAsTouched();
      this.cdr.detectChanges();
      return;
    }
    const payload = this.kidForm.getRawValue() as CreateKidRequest;
    this.svc.addKid(this.customer.id, payload).subscribe({
      next: (kid: KidDto) => {
        this.toast.success('Kid added successfully');
        this.customer?.kids?.push(kid);
        this.kidForm.reset({ gender: 'Male' });
        this.cdr.detectChanges();
      },
      error: (err: unknown) => {
        this.toast.error(apiErrorMessage(err, 'Failed to add kid'));
        this.cdr.detectChanges();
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
    this.cdr.detectChanges();
    this.svc.getCustomerEntitlements(customerId, 'ACTIVE').subscribe({
      next: (entitlements) => {
        this.entitlements = Array.isArray(entitlements) ? entitlements : [];
        this.entitlementsLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.entitlements = [];
        this.entitlementsLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  private loadAcceptances(customerId: number) {
    this.svc.listDisclaimerAcceptances(customerId).subscribe({
      next: (rows) => {
        this.acceptances = Array.isArray(rows) ? rows : [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.acceptances = [];
        this.cdr.detectChanges();
      },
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
