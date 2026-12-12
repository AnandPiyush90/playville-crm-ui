import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { BranchDisclaimerConfig, CustomerOnboardingRequest, CustomerService, CreateKidRequest, DisclaimerView, VisitPurpose } from '../../../customer.service';
import { Router, RouterModule } from '@angular/router';
import { ToastService } from '../../../toast/toast.service';
import { forkJoin, Subscription } from 'rxjs';
import { apiErrorMessage, controlError, optionalEmailValidator, optionalPhoneValidator } from '../../../shared/form-validation';
import { NativeToggleDirective } from '../../../shared/native-toggle.directive';

@Component({
  selector: 'app-customer-onboard',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, NativeToggleDirective],
  templateUrl: './customer-onboard.component.html',
  styleUrls: ['./customer-onboard.component.scss'],
})
export class CustomerOnboardComponent implements OnDestroy {
  @ViewChild('signatureCanvas') signatureCanvas?: ElementRef<HTMLCanvasElement>;
  form: FormGroup;
  loading = false;
  error = '';
  duplicateCustomerId?: number;
  disclaimerConfig?: BranchDisclaimerConfig;
  disclaimerDraftId?: number;
  disclaimerRequest?: DisclaimerView;
  disclaimerAcceptanceId?: number;
  disclaimerBusy = false;
  /** Which consent button is waiting on the server, so it can say so instead of just greying out. */
  preparingChannel?: 'TABLET' | 'EMAIL';
  /** Signing dialog is visible (opened immediately on click, before the server has responded). */
  signingOpen = false;
  /** Draft and signing request are still being created; signing is disabled until they exist. */
  signingPreparing = false;
  /** Active disclaimer preloaded with the page so its text shows the moment the dialog opens. */
  activeDisclaimer?: DisclaimerView;
  emailSent = false;
  signerName = '';
  signerRelationship = 'FATHER';
  acceptedTerms = false;
  disclaimerHtml?: SafeHtml;
  relationships = [
    { value: 'MOTHER', label: 'Mother' },
    { value: 'FATHER', label: 'Father' },
    { value: 'LEGAL_GUARDIAN', label: 'Legal guardian' },
    { value: 'OTHER', label: 'Other' },
  ];
  private drawing = false;
  private signatureDrawn = false;
  private disclaimerStatusSubscription?: Subscription;

  constructor(private fb: FormBuilder, private svc: CustomerService, private router: Router, private toast: ToastService, private sanitizer: DomSanitizer) {
    this.form = this.fb.group({
      parentName: ['', [Validators.required]],
      phoneNumber: ['', [Validators.required, optionalPhoneValidator]],
      email: ['', optionalEmailValidator],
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
    this.svc.getDisclaimerConfig().subscribe({
      next: config => { this.disclaimerConfig = config; this.preloadActiveDisclaimer(); },
      error: () => {
        this.disclaimerConfig = { disclaimerRequiredForPhysicalVisit: true, tabletSignatureEnabled: true, emailConfirmationEnabled: false, configurationReady: false };
        this.toast.error('Unable to load branch disclaimer settings. Physical onboarding stays locked until settings load.');
      },
    });
  }

  ngOnDestroy() { this.disclaimerStatusSubscription?.unsubscribe(); }
  onAcceptedTermsChange() {}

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

  private firstOnboardError(): string {
    const parent = this.fieldError('parentName', 'Parent name') || this.fieldError('phoneNumber', 'Phone number') || this.fieldError('email', 'Email') || this.fieldError('emergencyContactPhone', 'Emergency contact phone');
    if (parent) return parent;
    for (let i = 0; i < this.kids.length; i++) {
      const kid = this.kidError(i, 'kidName', `Child ${i + 1} name`) || this.kidError(i, 'dob', `Child ${i + 1} date of birth`) || this.kidError(i, 'gender', `Child ${i + 1} gender`);
      if (kid) return kid;
    }
    return 'Complete the highlighted fields, then save.';
  }

  submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error = this.firstOnboardError();
      this.toast.error(this.error);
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
    if (this.requiresDisclaimer() && !this.disclaimerAcceptanceId) {
      this.error = 'Complete the guardian disclaimer by tablet signature or email consent before continuing.';
      this.toast.error(this.error);
      return;
    }

    this.loading = true;
    this.error = '';
    if (raw.visitPurpose !== 'REGISTRATION_ONLY') {
      const payload: CustomerOnboardingRequest = {
        customer: {
          phoneNumber: raw.phoneNumber,
          parentName: raw.parentName,
          email: raw.email?.trim() || undefined,
          leadSource: raw.leadSource || undefined,
          disclaimerAccepted: Boolean(this.disclaimerAcceptanceId),
          disclaimerAcceptanceId: this.disclaimerAcceptanceId,
          emergencyContactName: raw.emergencyContactName || undefined,
          emergencyContactPhone: raw.emergencyContactPhone?.trim() || undefined,
          marketingConsent: Boolean(raw.marketingConsent),
        },
        kids,
        visitPurpose: raw.visitPurpose,
        trial: { campaignCode: raw.trialCampaignCode || undefined, notes: raw.trialNotes || undefined },
      };
      this.svc.onboardCustomer(payload).subscribe({
        next: (result) => {
          this.loading = false;
          if (raw.visitPurpose === 'COMPLIMENTARY_TRIAL') { this.toast.success('Trial visit is ready for check-in.'); this.router.navigate(['/admin/checkin'], { queryParams: { customerId: result.customer.id } }); }
          else { this.toast.success('Family created. Continue with package purchase.'); this.router.navigate(['/admin/purchases'], { queryParams: { customerId: result.customer.id } }); }
        },
        error: (error) => this.handleError(error, 'Unable to create the trial visit'),
      });
      return;
    }

    const customerPayload = {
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

  requiresDisclaimer() { return this.visitPurpose !== 'REGISTRATION_ONLY' && (this.disclaimerConfig?.disclaimerRequiredForPhysicalVisit ?? true); }
  disclaimerReady() { return Boolean(this.disclaimerConfig?.configurationReady); }
  canPrepareDisclaimer() { return this.form.controls['parentName'].valid && this.form.controls['phoneNumber'].valid && this.kids.valid; }
  prepareDisclaimer(channel: 'TABLET' | 'EMAIL') {
    if (!this.canPrepareDisclaimer()) { this.form.markAllAsTouched(); this.toast.error('Complete guardian and child details first.'); return; }
    if (channel === 'EMAIL' && (this.form.controls['email'].invalid || !this.form.controls['email'].value)) { this.toast.error('A valid guardian email is required.'); return; }
    // Settings were loaded with the page; only fetch them again if that initial load failed.
    if (this.disclaimerConfig?.configurationReady) { this.startDisclaimer(channel); return; }
    this.disclaimerBusy = true;
    this.preparingChannel = channel;
    this.svc.getDisclaimerConfig().subscribe({
      next: config => {
        this.disclaimerConfig = config;
        this.disclaimerBusy = false;
        this.preparingChannel = undefined;
        if (this.requiresDisclaimer() && !this.disclaimerReady()) {
          this.toast.error('Publish and activate a disclaimer template in Disclaimer Templates first.');
          return;
        }
        this.preloadActiveDisclaimer();
        this.startDisclaimer(channel);
      },
      error: err => this.disclaimerFailure(err, 'Unable to load branch disclaimer settings.'),
    });
  }
  private startDisclaimer(channel: 'TABLET' | 'EMAIL') {
    const raw = this.form.getRawValue();
    const payload = { parentName: raw.parentName, phoneNumber: raw.phoneNumber, email: raw.email?.trim() || undefined, visitPurpose: raw.visitPurpose, children: raw.kids };
    if (channel === 'TABLET') { this.openTablet(payload); return; }
    this.disclaimerBusy = true;
    this.preparingChannel = 'EMAIL';
    this.svc.createDisclaimerDraft(payload).subscribe({
      next: draft => { this.disclaimerDraftId = draft.id; this.sendEmail(draft.id); },
      error: err => this.disclaimerFailure(err, 'Unable to prepare the disclaimer.'),
    });
  }
  private preloadActiveDisclaimer() {
    if (!this.disclaimerConfig?.configurationReady || this.disclaimerConfig.tabletSignatureEnabled === false) return;
    this.svc.getActiveDisclaimer().subscribe({
      next: template => { this.activeDisclaimer = template; },
      error: () => { this.activeDisclaimer = undefined; }, // dialog falls back to the text returned when signing starts
    });
  }
  /**
   * Opens the signing dialog immediately with the preloaded disclaimer text, then creates the draft and
   * signing request in the background (one request). The guardian reads while that completes; only the
   * final "Accept and sign" button waits for it.
   */
  private openTablet(payload: Parameters<CustomerService['startTabletSigning']>[0]) {
    this.disclaimerRequest = undefined;
    this.signingOpen = true;
    this.signingPreparing = true;
    this.disclaimerHtml = this.activeDisclaimer?.contentHtml ? this.sanitizer.bypassSecurityTrustHtml(this.activeDisclaimer.contentHtml) : undefined;
    requestAnimationFrame(() => this.clearSignature());
    this.svc.startTabletSigning(payload).subscribe({
      next: request => {
        if (!this.signingOpen) return; // dialog was cancelled while preparing
        this.disclaimerDraftId = request.draftId;
        this.disclaimerRequest = request;
        // The request is bound to the branch's active template; show exactly that text if it differs.
        if (request.contentHtml && request.contentHtml !== this.activeDisclaimer?.contentHtml) {
          this.disclaimerHtml = this.sanitizer.bypassSecurityTrustHtml(request.contentHtml);
        }
        this.signingPreparing = false;
      },
      error: err => {
        this.closeSigning();
        this.disclaimerFailure(err, 'Unable to start tablet signing.');
      },
    });
  }
  private closeSigning() {
    this.signingOpen = false;
    this.signingPreparing = false;
    this.disclaimerRequest = undefined;
  }
  private sendEmail(draftId: number) {
    this.svc.requestDisclaimerEmail(draftId).subscribe({
      next: () => {
        this.disclaimerBusy = false;
        this.preparingChannel = undefined;
        this.emailSent = true;
        this.toast.success('Consent email sent. Waiting for the guardian to accept.');
        this.disclaimerStatusSubscription?.unsubscribe();
        this.disclaimerStatusSubscription = this.svc.watchDisclaimerStatus(draftId).subscribe({
          next: status => this.applyEmailConsent(status),
          error: () => this.toast.error('Live consent updates are unavailable. Use Check consent status to refresh manually.'),
        });
      },
      error: err => this.disclaimerFailure(err, 'Unable to send the disclaimer email.'),
    });
  }
  checkEmailConsent() { if (!this.disclaimerDraftId) return; this.svc.getDisclaimerDraft(this.disclaimerDraftId).subscribe({ next: draft => this.applyEmailConsent(draft) }); }
  private applyEmailConsent(draft: DisclaimerView) {
    if (draft.status === 'SIGNED' && draft.acceptanceId) {
      this.disclaimerAcceptanceId = draft.acceptanceId;
      this.emailSent = false;
      this.disclaimerStatusSubscription?.unsubscribe();
      this.toast.success('Email consent received.');
    }
  }
  signatureStart(event: PointerEvent) { const canvas = this.signatureCanvas?.nativeElement; if (!canvas) return; this.drawing = true; canvas.setPointerCapture(event.pointerId); const p = this.point(event, canvas); const context = canvas.getContext('2d')!; context.beginPath(); context.moveTo(p.x, p.y); }
  signatureMove(event: PointerEvent) { const canvas = this.signatureCanvas?.nativeElement; if (!canvas || !this.drawing) return; const p = this.point(event, canvas); const context = canvas.getContext('2d')!; context.lineWidth = 2.5; context.lineCap = 'round'; context.strokeStyle = '#17233c'; context.lineTo(p.x, p.y); context.stroke(); this.signatureDrawn = true; }
  signatureEnd() { this.drawing = false; }
  clearSignature() {
    const canvas = this.signatureCanvas?.nativeElement;
    if (!canvas) return;
    const width = Math.max(canvas.clientWidth || 500, 320);
    const height = 180;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const context = canvas.getContext('2d')!;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    this.signatureDrawn = false;
  }
  completeTabletSignature() { if (!this.disclaimerRequest || !this.signerName.trim() || !this.signerRelationship.trim() || !this.acceptedTerms || !this.signatureDrawn) { this.toast.error('Enter signer details, accept the disclaimer, and draw a signature.'); return; } this.disclaimerBusy = true; this.svc.acceptTabletDisclaimer(this.disclaimerRequest.id, { signerName: this.signerName.trim(), signerRelationship: this.signerRelationship.trim(), confirmedReadAndAccepted: true, signatureDataUrl: this.signatureCanvas!.nativeElement.toDataURL('image/png') }).subscribe({ next: acceptance => { this.disclaimerAcceptanceId = acceptance.acceptanceId || acceptance.id; this.closeSigning(); this.disclaimerBusy = false; this.toast.success('Guardian disclaimer signed.'); }, error: err => this.disclaimerFailure(err, 'Unable to save the signature.') }); }
  cancelDisclaimer() { this.closeSigning(); }
  private point(event: PointerEvent, canvas: HTMLCanvasElement) { const rect = canvas.getBoundingClientRect(); return { x: event.clientX - rect.left, y: event.clientY - rect.top }; }
  private disclaimerFailure(error: any, fallback: string) { this.disclaimerBusy = false; this.preparingChannel = undefined; this.toast.error(apiErrorMessage(error, fallback)); }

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
