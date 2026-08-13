import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { BranchDto, CrmApiService, DisclaimerTemplateView } from '../crm-api.service';
import { ToastService } from '../../toast/toast.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage, controlError, optionalPhoneValidator } from '../../shared/form-validation';

@Component({
  selector: 'app-branches',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LoadingSpinnerComponent],
  templateUrl: './branches.component.html',
  styleUrls: ['./branches.component.scss'],
})
export class BranchesComponent implements OnInit {
  private fb = inject(FormBuilder);
  branches: BranchDto[] = [];
  templates: DisclaimerTemplateView[] = [];
  selected?: BranchDto;
  loading = false;
  templateBusy = false;
  error = '';
  editingTemplateId?: number;

  form = this.fb.group({
    branchName: ['', Validators.required],
    address: ['', Validators.required],
    city: ['', Validators.required],
    phone: ['', [Validators.required, optionalPhoneValidator]],
    alternatePhone: ['', optionalPhoneValidator],
    timezone: ['Asia/Kolkata', Validators.required],
    openTime: ['', Validators.required],
    closeTime: ['', Validators.required],
    closedDay: [''],
    notificationEmail: ['', Validators.email],
    invoiceLegalName: ['', Validators.maxLength(150)],
    invoicePrefix: ['', [Validators.maxLength(20), Validators.pattern(/^[A-Z0-9][A-Z0-9/-]{0,19}$/)]],
    settlementRate: [0, [Validators.min(0), Validators.max(100)]],
    gstin: ['', Validators.pattern(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/)],
    panNumber: ['', Validators.pattern(/^[A-Z]{5}[0-9]{4}[A-Z]$/)],
    taxState: ['', Validators.maxLength(60)],
    taxStateCode: ['', Validators.pattern(/^[0-9]{2}$/)],
    invoiceTerms: ['', Validators.maxLength(5000)],
    invoiceFooter: ['', Validators.maxLength(500)],
    emailSharingEnabled: [false],
    invoiceFromEmail: ['', Validators.email],
    invoiceReplyToEmail: ['', Validators.email],
    whatsappSharingEnabled: [false],
    whatsappPhoneNumberId: ['', Validators.pattern(/^[0-9]{5,30}$/)],
    whatsappInvoiceTemplateName: ['', Validators.pattern(/^[a-z0-9_]{1,512}$/)],
    whatsappLanguageCode: ['en', Validators.pattern(/^[a-z]{2,3}(?:_[A-Z]{2})?$/)],
    disclaimerRequiredForPhysicalVisit: [true],
    tabletSignatureEnabled: [true],
    emailConfirmationEnabled: [false],
    disclaimerEmailLinkTtlHours: [24, [Validators.min(1), Validators.max(72)]],
    disclaimerResignOnNewVersion: [true],
    activeDisclaimerTemplateId: [null as number | null],
  });

  templateForm = this.fb.group({
    templateCode: ['PLAYVILLE_WAIVER', Validators.required],
    version: ['1.0', Validators.required],
    title: ['PlayVille Guardian Disclaimer', Validators.required],
    contentHtml: ['<p>I confirm that I am the parent or legal guardian, I have read this disclaimer, and I accept the risks of indoor play at PlayVille.</p>', Validators.required],
  });

  constructor(private api: CrmApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();
    this.api.listBranches().subscribe({
      next: (rows: any) => {
        this.branches = this.asArray<BranchDto>(rows);
        const current = this.selected ? this.branches.find(branch => branch.id === this.selected?.id) : this.branches[0];
        if (current) this.select(current);
        this.loading = false;
        this.error = '';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || err?.message || 'Unable to load branches';
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
    this.loadTemplates();
  }

  loadTemplates() {
    this.api.listDisclaimerTemplates().subscribe({
      next: (rows: any) => {
        this.templates = this.asArray<DisclaimerTemplateView>(rows);
        this.cdr.detectChanges();
      },
      error: () => {
        this.templates = [];
      },
    });
  }

  get templateCodeControl() { return this.templateForm.controls['templateCode'] as FormControl<string | null>; }
  get templateVersionControl() { return this.templateForm.controls['version'] as FormControl<string | null>; }
  get templateTitleControl() { return this.templateForm.controls['title'] as FormControl<string | null>; }
  get templateContentControl() { return this.templateForm.controls['contentHtml'] as FormControl<string | null>; }

  publishedTemplates() {
    return this.templates.filter(template => template.status === 'PUBLISHED');
  }

  private asArray<T>(value: any): T[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    return [];
  }

  select(branch: BranchDto) {
    this.selected = branch;
    this.form.patchValue({
      branchName: branch.branchName,
      address: branch.address ?? '',
      city: branch.city ?? '',
      phone: branch.phone ?? '',
      alternatePhone: branch.alternatePhone ?? '',
      timezone: branch.timezone ?? 'Asia/Kolkata',
      openTime: branch.openTime ?? '',
      closeTime: branch.closeTime ?? '',
      closedDay: branch.closedDay ?? '',
      notificationEmail: branch.notificationEmail ?? '',
      invoiceLegalName: branch.invoiceLegalName ?? '',
      invoicePrefix: branch.invoicePrefix ?? branch.branchCode,
      settlementRate: branch.settlementRate ?? 0,
      gstin: branch.gstin ?? '',
      panNumber: branch.panNumber ?? '',
      taxState: branch.taxState ?? '',
      taxStateCode: branch.taxStateCode ?? '',
      invoiceTerms: branch.invoiceTerms ?? '',
      invoiceFooter: branch.invoiceFooter ?? '',
      emailSharingEnabled: branch.emailSharingEnabled ?? false,
      invoiceFromEmail: branch.invoiceFromEmail ?? '',
      invoiceReplyToEmail: branch.invoiceReplyToEmail ?? '',
      whatsappSharingEnabled: branch.whatsappSharingEnabled ?? false,
      whatsappPhoneNumberId: branch.whatsappPhoneNumberId ?? '',
      whatsappInvoiceTemplateName: branch.whatsappInvoiceTemplateName ?? '',
      whatsappLanguageCode: branch.whatsappLanguageCode ?? 'en',
      disclaimerRequiredForPhysicalVisit: branch.disclaimerRequiredForPhysicalVisit ?? true,
      tabletSignatureEnabled: branch.tabletSignatureEnabled ?? true,
      emailConfirmationEnabled: branch.emailConfirmationEnabled ?? false,
      disclaimerEmailLinkTtlHours: branch.disclaimerEmailLinkTtlHours ?? 24,
      disclaimerResignOnNewVersion: branch.disclaimerResignOnNewVersion ?? true,
      activeDisclaimerTemplateId: branch.activeDisclaimerTemplateId ?? null,
    });
  }

  setDisclaimerRequired(required: boolean) {
    this.form.patchValue({ disclaimerRequiredForPhysicalVisit: required });
  }

  save() {
    if (!this.selected || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    if (raw.gstin && (!raw.invoiceLegalName?.trim() || !raw.taxState?.trim() || !raw.taxStateCode?.trim())) { this.toast.error('Legal name, tax state, and state code are mandatory when GSTIN is configured.'); return; }
    if (raw.emailSharingEnabled && !raw.invoiceFromEmail?.trim()) { this.toast.error('From email is mandatory when invoice email sharing is enabled.'); return; }
    if (raw.whatsappSharingEnabled && !raw.whatsappPhoneNumberId?.trim()) { this.toast.error('WhatsApp phone number ID is mandatory when WhatsApp sharing is enabled.'); return; }
    if (raw.disclaimerRequiredForPhysicalVisit && !raw.activeDisclaimerTemplateId) {
      this.toast.error('Publish and select an active disclaimer template before requiring guardian signatures.');
      return;
    }
    if (raw.disclaimerRequiredForPhysicalVisit && !raw.tabletSignatureEnabled && !raw.emailConfirmationEnabled) {
      this.toast.error('Enable tablet/mobile signing or email consent when the disclaimer is required.');
      return;
    }
    this.loading = true;
    this.api.updateBranch(this.selected.id, {
      branchName: raw.branchName ?? undefined,
      address: raw.address ?? undefined,
      city: raw.city ?? undefined,
      phone: raw.phone ?? undefined,
      alternatePhone: raw.alternatePhone ?? undefined,
      timezone: raw.timezone ?? 'Asia/Kolkata',
      openTime: raw.openTime ?? undefined,
      closeTime: raw.closeTime ?? undefined,
      closedDay: raw.closedDay ?? undefined,
      notificationEmail: raw.notificationEmail ?? undefined,
      invoiceLegalName: raw.invoiceLegalName?.trim() ?? '',
      invoicePrefix: raw.invoicePrefix?.trim().toUpperCase() ?? '',
      settlementRate: raw.settlementRate ?? 0,
      gstin: raw.gstin?.trim().toUpperCase() ?? '',
      panNumber: raw.panNumber?.trim().toUpperCase() ?? '',
      taxState: raw.taxState?.trim() ?? '',
      taxStateCode: raw.taxStateCode?.trim() ?? '',
      invoiceTerms: raw.invoiceTerms?.trim() ?? '',
      invoiceFooter: raw.invoiceFooter?.trim() ?? '',
      emailSharingEnabled: raw.emailSharingEnabled ?? false,
      invoiceFromEmail: raw.invoiceFromEmail?.trim() ?? '',
      invoiceReplyToEmail: raw.invoiceReplyToEmail?.trim() ?? '',
      whatsappSharingEnabled: raw.whatsappSharingEnabled ?? false,
      whatsappPhoneNumberId: raw.whatsappPhoneNumberId?.trim() ?? '',
      whatsappInvoiceTemplateName: raw.whatsappInvoiceTemplateName?.trim() ?? '',
      whatsappLanguageCode: raw.whatsappLanguageCode?.trim() || 'en',
      disclaimerRequiredForPhysicalVisit: raw.disclaimerRequiredForPhysicalVisit ?? false,
      tabletSignatureEnabled: raw.tabletSignatureEnabled ?? true,
      emailConfirmationEnabled: raw.emailConfirmationEnabled ?? false,
      disclaimerEmailLinkTtlHours: raw.disclaimerEmailLinkTtlHours ?? 24,
      disclaimerResignOnNewVersion: raw.disclaimerResignOnNewVersion ?? true,
      activeDisclaimerTemplateId: raw.activeDisclaimerTemplateId ?? 0,
    }).pipe(finalize(() => (this.loading = false))).subscribe({
      next: () => {
        this.toast.success('Branch updated');
        this.load();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to update branch')),
    });
  }

  saveTemplate() {
    if (this.templateForm.invalid) {
      this.templateForm.markAllAsTouched();
      return;
    }
    const payload = this.templateForm.getRawValue() as { templateCode: string; version: string; title: string; contentHtml: string };
    this.templateBusy = true;
    const request = this.editingTemplateId
      ? this.api.updateDisclaimerTemplate(this.editingTemplateId, payload)
      : this.api.createDisclaimerTemplate(payload);
    request.pipe(finalize(() => (this.templateBusy = false))).subscribe({
      next: () => {
        this.toast.success(this.editingTemplateId ? 'Draft template updated' : 'Draft template created');
        this.editingTemplateId = undefined;
        this.loadTemplates();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to save the disclaimer template')),
    });
  }

  editTemplate(template: DisclaimerTemplateView) {
    this.editingTemplateId = template.id;
    this.templateForm.patchValue({
      templateCode: template.templateCode ?? 'PLAYVILLE_WAIVER',
      version: template.version ?? '1.0',
      title: template.title ?? '',
      contentHtml: template.contentHtml ?? '',
    });
  }

  publishTemplate(template: DisclaimerTemplateView) {
    this.templateBusy = true;
    this.api.publishDisclaimerTemplate(template.id).pipe(finalize(() => (this.templateBusy = false))).subscribe({
      next: (published) => {
        this.toast.success('Template published. Select it as the active version, then save branch settings.');
        this.form.patchValue({ activeDisclaimerTemplateId: published.id });
        this.loadTemplates();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to publish the template')),
    });
  }

  fieldError(name: string, label: string): string {
    return controlError(this.form.get(name), label);
  }
}
