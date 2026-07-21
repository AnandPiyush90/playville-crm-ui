import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CustomerOnboardingRequest, CustomerService, CreateCustomerRequest, CreateKidRequest, VisitPurpose } from '../../../customer.service';
import { Router } from '@angular/router';
import { ToastService } from '../../../toast/toast.service';
import { forkJoin } from 'rxjs';
import { apiErrorMessage, controlError, optionalPhoneValidator } from '../../../shared/form-validation';

@Component({
  selector: 'app-customer-onboard',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './customer-onboard.component.html',
  styleUrls: ['./customer-onboard.component.scss'],
})
export class CustomerOnboardComponent {
  form: FormGroup;
  loading = false;
  error = '';
  duplicateCustomerId?: number;

  constructor(private fb: FormBuilder, private svc: CustomerService, private router: Router, private toast: ToastService) {
    this.form = this.fb.group({
      parentName: ['', [Validators.required]],
      phoneNumber: ['', [Validators.required, optionalPhoneValidator]],
      email: ['', Validators.email],
      leadSource: [''],
      disclaimerAccepted: [false],
      emergencyContactName: [''],
      emergencyContactPhone: ['', optionalPhoneValidator],
      marketingConsent: [false],
      visitPurpose: ['COMPLIMENTARY_TRIAL' as VisitPurpose, Validators.required],
      trialCampaignCode: ['FIRST_VISIT'],
      trialNotes: [''],
      kids: this.fb.array([this.createKidFormGroup()]),
    });
  }

  get kids(): FormArray<FormGroup> {
    return this.form.controls['kids'] as FormArray<FormGroup>;
  }

  get visitPurpose(): VisitPurpose {
    return this.form.controls['visitPurpose'].value as VisitPurpose;
  }

  addKid() {
    this.kids.push(this.createKidFormGroup());
  }

  removeKid(index: number) {
    if (this.kids.length > 1) this.kids.removeAt(index);
  }

  private createKidFormGroup(): FormGroup {
    return this.fb.group({
      kidName: ['', Validators.required],
      dob: ['', Validators.required],
      gender: ['Male', Validators.required],
      specialNotes: [''],
    });
  }

  fieldError(name: string, label: string): string {
    return controlError(this.form.get(name), label);
  }

  kidError(index: number, name: string, label: string): string {
    return controlError(this.kids.at(index).get(name), label);
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.error = '';
    this.duplicateCustomerId = undefined;
    const raw = this.form.getRawValue();
    const kids = (raw.kids ?? []) as CreateKidRequest[];
    if (!kids.length) {
      this.error = 'Add at least one child before saving the customer.';
      this.toast.error(this.error);
      return;
    }
    if (raw.visitPurpose === 'COMPLIMENTARY_TRIAL' && !raw.disclaimerAccepted) {
      this.error = 'Confirm the customer disclaimer before starting a trial visit.';
      this.toast.error(this.error);
      return;
    }

    this.loading = true;
    this.error = '';
    if (raw.visitPurpose === 'COMPLIMENTARY_TRIAL') {
      const payload: CustomerOnboardingRequest = {
        customer: {
          phoneNumber: raw.phoneNumber,
          parentName: raw.parentName,
          email: raw.email?.trim() || undefined,
          leadSource: raw.leadSource || undefined,
          disclaimerAccepted: Boolean(raw.disclaimerAccepted),
          emergencyContactName: raw.emergencyContactName || undefined,
          emergencyContactPhone: raw.emergencyContactPhone?.trim() || undefined,
          marketingConsent: Boolean(raw.marketingConsent),
          disclaimerVersion: '2026-01',
        },
        kids,
        visitPurpose: raw.visitPurpose,
        trial: { campaignCode: raw.trialCampaignCode || undefined, notes: raw.trialNotes || undefined },
      };
      this.svc.onboardCustomer(payload).subscribe({
        next: (result) => {
          this.loading = false;
          this.toast.success('Trial visit is ready for check-in.');
          this.router.navigate(['/admin/checkin'], { queryParams: { customerId: result.customer.id } });
        },
        error: (error) => this.handleError(error, 'Unable to create the trial visit'),
      });
      return;
    }

    const customerPayload: CreateCustomerRequest = {
      phoneNumber: raw.phoneNumber,
      parentName: raw.parentName,
      email: raw.email?.trim() || undefined,
      leadSource: raw.leadSource || undefined,
      disclaimerAccepted: Boolean(raw.disclaimerAccepted),
    };
    this.svc.createCustomer(customerPayload).subscribe({
      next: (customer) => forkJoin(kids.map((kid) => this.svc.addKid(customer.id, kid))).subscribe({
        next: () => {
          this.loading = false;
          this.toast.success('Customer created successfully.');
          if (raw.visitPurpose === 'BUY_PACKAGE_NOW') {
            this.router.navigate(['/admin/purchases'], { queryParams: { customerId: customer.id } });
          } else {
            this.router.navigate(['/admin/customers', customer.id]);
          }
        },
        error: (error) => this.handleError(error, 'Customer created, but one or more children could not be saved'),
      }),
      error: (error) => this.handleError(error, 'Unable to create customer'),
    });
  }

  private handleError(error: any, fallback: string) {
    this.loading = false;
    this.duplicateCustomerId = this.extractExistingCustomerId(error);
    this.error = apiErrorMessage(error, fallback);
    if (error?.status === 409 && this.duplicateCustomerId) {
      this.error = `${this.error} Open the existing customer record instead.`;
    }
    this.toast.error(this.error);
  }

  openExistingCustomer() {
    if (this.duplicateCustomerId) {
      this.router.navigate(['/admin/customers', this.duplicateCustomerId]);
    }
  }

  private extractExistingCustomerId(error: any): number | undefined {
    const body = error?.error?.data ?? error?.error;
    const value = body?.existingCustomerId ?? body?.customerId ?? body?.id;
    const id = Number(value);
    return Number.isFinite(id) && id > 0 ? id : undefined;
  }
}
