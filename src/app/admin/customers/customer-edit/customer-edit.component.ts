import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CustomerService, CustomerDto, UpdateCustomerRequest } from '../../../customer.service';
import { ToastService } from '../../../toast/toast.service';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { apiErrorMessage, controlError, optionalPhoneValidator } from '../../../shared/form-validation';
import { NativeToggleDirective } from '../../../shared/native-toggle.directive';

@Component({
  selector: 'app-customer-edit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, NativeToggleDirective],
  templateUrl: './customer-edit.component.html',
  styleUrls: ['./customer-edit.component.scss'],
})
export class CustomerEditComponent implements OnInit {
  form: FormGroup;
  customer?: CustomerDto;
  loading = false;
  error = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private svc: CustomerService,
    private toast: ToastService,
    private fb: FormBuilder,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      parentName: ['', Validators.required],
      phoneNumber: ['', [Validators.required, optionalPhoneValidator]],
      email: ['', Validators.email],
      leadSource: [''],
      disclaimerAccepted: [false],
    });
  }

  fieldError(name: string, label: string): string {
    return controlError(this.form.get(name), label);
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
          this.form.patchValue({
            parentName: customer.parentName ?? '',
            phoneNumber: customer.phoneNumber ?? '',
            email: customer.email ?? '',
            leadSource: customer.leadSource ?? '',
            disclaimerAccepted: !!customer.disclaimerAccepted,
          });
        },
        error: (err: unknown) => {
          this.customer = undefined;
          this.error = apiErrorMessage(err, 'Failed to load customer.');
        },
      });
  }

  save() {
    if (!this.customer || this.form.invalid) {
      this.form.markAllAsTouched();
      this.cdr.detectChanges();
      return;
    }
    this.loading = true;
    this.cdr.detectChanges();
    const payload = this.form.getRawValue() as UpdateCustomerRequest;
    this.svc.updateCustomer(this.customer.id, payload).subscribe({
      next: () => {
        this.toast.success('Customer updated successfully');
        this.router.navigate(['/admin/customers', this.customer?.id]);
      },
      error: (err: unknown) => {
        this.loading = false;
        this.error = apiErrorMessage(err, 'Update failed');
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }
}
