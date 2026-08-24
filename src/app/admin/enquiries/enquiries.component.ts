import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { CrmApiService, EnquiryRequest, EnquiryResponse, EnquiryStatus, LeadSource } from '../crm-api.service';
import { ToastService } from '../../toast/toast.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { finalize } from 'rxjs/operators';
import { apiErrorMessage, controlError, optionalEmailValidator, optionalPhoneValidator } from '../../shared/form-validation';
import { NativeToggleDirective } from '../../shared/native-toggle.directive';

@Component({
  selector: 'app-enquiries',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, LoadingSpinnerComponent, NativeToggleDirective],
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
  private createIdempotencyKey = '';

  form = this.fb.group({
    parentName: ['', Validators.required], phoneNumber: ['', [Validators.required, optionalPhoneValidator]], email: ['', optionalEmailValidator], leadSource: [''],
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
    if (this.saving || this.editingId) return;
    if (!this.validateForm()) return;
    this.saving = true;
    this.cdr.detectChanges();
    const key = this.createIdempotencyKey || (this.createIdempotencyKey = this.newIdempotencyKey());
    this.api.createEnquiry(this.formPayload(), key).pipe(finalize(() => {
      this.saving = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: () => {
        this.createIdempotencyKey = '';
        this.form.reset();
        this.toast.success('Enquiry created successfully.');
        this.load();
      },
      error: (error) => { this.toast.error(apiErrorMessage(error, 'Unable to create enquiry.')); },
    });
  }

  update() {
    if (this.saving || !this.editingId) return;
    if (!this.validateForm()) return;
    this.saving = true;
    this.cdr.detectChanges();
    const payload = this.formPayload();
    this.api.updateEnquiry(this.editingId, payload).pipe(finalize(() => {
      this.saving = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: (updated) => {
        this.toast.success('Enquiry updated successfully.');
        this.cancelEdit();
        this.selectedEnquiry = updated;
        this.load();
      },
      error: (error) => {
        this.toast.error(apiErrorMessage(error, 'Unable to update enquiry.'));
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
    if (this.saving) return;
    this.saving = true;
    this.cdr.detectChanges();
    this.api.convertEnquiry(enquiry.id).pipe(finalize(() => {
      this.saving = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: (result) => {
        enquiry.status = 'CONVERTED_TO_CUSTOMER';
        this.toast.success('Enquiry converted to customer.');
        if (result.convertedCustomerId) this.router.navigate(['/admin/customers', result.convertedCustomerId]);
        else this.load();
      },
      error: (error) => { this.toast.error(apiErrorMessage(error, 'Unable to convert enquiry.')); },
    });
  }

  label(status: string) { return status.replace(/_/g, ' '); }

  fieldError(name: string, label: string): string {
    return controlError(this.form.get(name), label);
  }

  openDatePicker(event: Event) {
    const input = (event.currentTarget as HTMLElement).querySelector('input[type="date"]') as HTMLInputElement | null;
    try { input?.showPicker?.(); } catch { /* picker already open or not supported */ }
  }

  private validateForm(): boolean {
    this.form.markAllAsTouched();
    this.cdr.detectChanges();
    if (this.form.valid) return true;
    const labels: Record<string, string> = { parentName: 'Guardian name', phoneNumber: 'Phone number', email: 'Email' };
    for (const [name, label] of Object.entries(labels)) {
      const message = this.fieldError(name, label);
      if (message) {
        this.toast.error(message);
        return false;
      }
    }
    this.toast.error('Fix the highlighted fields, then create the enquiry.');
    return false;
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

  private newIdempotencyKey(): string {
    return globalThis.crypto?.randomUUID?.() ?? `enquiry-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}
