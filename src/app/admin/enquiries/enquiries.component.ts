import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { CrmApiService, EnquiryRequest, EnquiryResponse, EnquiryStatus, LeadSource } from '../crm-api.service';
import { ToastService } from '../../toast/toast.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage, controlError, optionalPhoneValidator } from '../../shared/form-validation';

@Component({
  selector: 'app-enquiries',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, LoadingSpinnerComponent],
  templateUrl: './enquiries.component.html',
  styleUrls: ['./enquiries.component.scss'],
})
export class EnquiriesComponent implements OnInit {
  private fb = inject(FormBuilder);
  readonly statuses: EnquiryStatus[] = ['NEW', 'CONTACTED', 'VISIT_SCHEDULED', 'CONVERTED_TO_CUSTOMER', 'LOST'];
  readonly leadSources: Array<{ value: LeadSource; label: string }> = [
    { value: 'Walk_in', label: 'Walk-in' }, { value: 'Google', label: 'Google' },
    { value: 'Instagram', label: 'Instagram' }, { value: 'Facebook', label: 'Facebook' },
    { value: 'Friend_Referral', label: 'Friend referral' }, { value: 'School', label: 'School' },
    { value: 'Other', label: 'Other' },
  ];
  enquiries: EnquiryResponse[] = [];
  statusFilter: EnquiryStatus | '' = '';
  search = '';
  loading = false;
  saving = false;
  error = '';
  editingId?: number;
  selectedEnquiry?: EnquiryResponse;

  form = this.fb.group({
    parentName: ['', Validators.required], phoneNumber: ['', [Validators.required, optionalPhoneValidator]], email: ['', Validators.email], leadSource: [''],
    childName: [''], childDob: [''], notes: [''],
  });

  constructor(private api: CrmApiService, private router: Router, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.error = '';
    this.api.listEnquiries(this.statusFilter || undefined, this.search.trim() || undefined).subscribe({
      next: (result) => { this.enquiries = this.asArray(result); this.loading = false; this.cdr.detectChanges(); },
      error: (error) => { this.enquiries = []; this.loading = false; this.error = apiErrorMessage(error, 'Unable to load enquiries.'); this.cdr.detectChanges(); },
    });
  }

  create() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const raw = this.form.getRawValue();
    const payload: EnquiryRequest = {
      parentName: raw.parentName || '', phoneNumber: raw.phoneNumber || '', email: raw.email || undefined,
      leadSource: (raw.leadSource || undefined) as LeadSource | undefined, childName: raw.childName || undefined, childDob: raw.childDob || undefined, notes: raw.notes || undefined,
    };
    this.api.createEnquiry(payload).subscribe({
      next: () => { this.saving = false; this.form.reset(); this.toast.success('Enquiry created successfully.'); this.load(); },
      error: (error) => { this.saving = false; this.toast.error(apiErrorMessage(error, 'Unable to create enquiry.')); this.cdr.detectChanges(); },
    });
  }

  update() {
    if (!this.editingId) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const payload = this.formPayload();
    this.api.updateEnquiry(this.editingId, payload).subscribe({
      next: (updated) => {
        this.saving = false;
        this.toast.success('Enquiry updated successfully.');
        this.cancelEdit();
        this.selectedEnquiry = updated;
        this.load();
      },
      error: (error) => {
        this.saving = false;
        this.toast.error(apiErrorMessage(error, 'Unable to update enquiry.'));
        this.cdr.detectChanges();
      },
    });
  }

  edit(enquiry: EnquiryResponse) {
    this.editingId = enquiry.id;
    this.form.reset({
      parentName: enquiry.parentName || '',
      phoneNumber: enquiry.phoneNumber || '',
      email: enquiry.email || '',
      leadSource: enquiry.leadSource || '',
      childName: enquiry.childName || '',
      childDob: enquiry.childDob || '',
      notes: enquiry.notes || '',
    });
  }

  cancelEdit() {
    this.editingId = undefined;
    this.form.reset();
  }

  view(enquiry: EnquiryResponse) {
    this.selectedEnquiry = enquiry;
    this.api.getEnquiry(enquiry.id).subscribe({
      next: (detail) => {
        this.selectedEnquiry = detail;
        this.cdr.detectChanges();
      },
      error: () => undefined,
    });
  }

  setStatus(enquiry: EnquiryResponse, status: string) {
    const nextStatus = status as EnquiryStatus;
    this.api.updateEnquiryStatus(enquiry.id, nextStatus).subscribe({
      next: (updated) => { enquiry.status = updated.status || nextStatus; this.toast.success('Enquiry status updated.'); this.cdr.detectChanges(); },
      error: (error) => this.toast.error(apiErrorMessage(error, 'Unable to update enquiry status.')),
    });
  }

  convert(enquiry: EnquiryResponse) {
    this.saving = true;
    this.api.convertEnquiry(enquiry.id).subscribe({
      next: (result) => {
        this.saving = false;
        enquiry.status = 'CONVERTED_TO_CUSTOMER';
        this.toast.success('Enquiry converted to customer.');
        if (result.convertedCustomerId) this.router.navigate(['/admin/customers', result.convertedCustomerId]);
        else this.load();
      },
      error: (error) => { this.saving = false; this.toast.error(apiErrorMessage(error, 'Unable to convert enquiry.')); this.cdr.detectChanges(); },
    });
  }

  label(status: string) { return status.replace(/_/g, ' '); }

  fieldError(name: string, label: string): string {
    return controlError(this.form.get(name), label);
  }

  private formPayload(): EnquiryRequest {
    const raw = this.form.getRawValue();
    return {
      parentName: raw.parentName || '',
      phoneNumber: raw.phoneNumber || '',
      email: raw.email || undefined,
      leadSource: (raw.leadSource || undefined) as LeadSource | undefined,
      childName: raw.childName || undefined,
      childDob: raw.childDob || undefined,
      notes: raw.notes || undefined,
    };
  }

  private asArray(value: any): EnquiryResponse[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    if (Array.isArray(value?.data)) return value.data;
    return [];
  }
}
