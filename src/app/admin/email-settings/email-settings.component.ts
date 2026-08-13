import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';
import { ToastService } from '../../toast/toast.service';
import { EmailProviderConfig, EmailSettingsApiService } from './email-settings-api.service';

@Component({
  selector: 'app-email-settings', standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LoadingSpinnerComponent],
  templateUrl: './email-settings.component.html', styleUrls: ['./email-settings.component.scss'],
})
export class EmailSettingsComponent implements OnInit {
  private fb = inject(FormBuilder);
  config: EmailProviderConfig | null = null;
  loading = true; saving = false; testing = false; error = '';
  form = this.fb.group({
    providerType: this.fb.nonNullable.control<'GMAIL_SMTP' | 'CUSTOM_SMTP'>('GMAIL_SMTP'),
    host: ['smtp.gmail.com'], port: this.fb.nonNullable.control(587, [Validators.required, Validators.min(1), Validators.max(65535)]),
    username: ['', Validators.required], password: [''], tlsMode: this.fb.nonNullable.control<'STARTTLS' | 'SSL_TLS'>('STARTTLS'),
    fromEmail: ['', [Validators.required, Validators.email]], fromName: ['', [Validators.required, Validators.maxLength(120)]],
    replyToEmail: ['', Validators.email], enabled: this.fb.nonNullable.control(false),
  });
  testForm = this.fb.group({ recipient: ['', [Validators.required, Validators.email]] });

  constructor(private api: EmailSettingsApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}
  ngOnInit() { this.form.controls.providerType.valueChanges.subscribe(() => this.applyProviderPreset()); this.load(); }

  load() {
    this.loading = true; this.error = '';
    this.api.getConfig().subscribe({
      next: config => { this.config = config; this.populate(config); this.loading = false; this.cdr.detectChanges(); },
      error: err => { this.loading = false; this.error = apiErrorMessage(err, 'Unable to load email configuration.'); this.cdr.detectChanges(); },
    });
  }

  selectProvider(providerType: 'GMAIL_SMTP' | 'CUSTOM_SMTP') { this.form.controls.providerType.setValue(providerType); this.form.markAsDirty(); }
  applyProviderPreset() {
    const gmail = this.isGmail();
    if (gmail) this.form.patchValue({ host: 'smtp.gmail.com', port: 587, tlsMode: 'STARTTLS' }, { emitEvent: false });
    this.form.controls.host.setValidators(gmail ? [] : [Validators.required]); this.form.controls.host.updateValueAndValidity({ emitEvent: false });
  }
  isGmail() { return this.form.controls.providerType.value === 'GMAIL_SMTP'; }

  save() {
    if (this.form.invalid || (!this.config?.passwordConfigured && !this.form.controls.password.value)) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue(); this.saving = true; this.error = '';
    this.api.saveConfig({ providerType: v.providerType, host: v.host?.trim() || undefined, port: v.port, username: v.username?.trim() || '', password: v.password?.trim() || undefined, tlsMode: v.tlsMode, fromEmail: v.fromEmail?.trim() || '', fromName: v.fromName?.trim() || '', replyToEmail: v.replyToEmail?.trim() || undefined, enabled: v.enabled }).pipe(finalize(() => { this.saving = false; this.cdr.detectChanges(); })).subscribe({
      next: saved => { this.config = saved; this.populate(saved); this.toast.success('Email configuration saved.'); },
      error: err => { this.error = apiErrorMessage(err, 'Unable to save email configuration.'); this.toast.error(this.error); },
    });
  }

  sendTest() {
    if (!this.config || this.form.dirty) { this.toast.error('Save your configuration before sending a test.'); return; }
    if (this.testForm.invalid) { this.testForm.markAllAsTouched(); return; }
    this.testing = true;
    this.api.testConfig(this.testForm.controls.recipient.value!.trim()).pipe(finalize(() => { this.testing = false; this.cdr.detectChanges(); })).subscribe({
      next: tested => { this.config = tested; this.toast.success('Test email sent successfully.'); },
      error: err => { this.toast.error(apiErrorMessage(err, 'Test email could not be sent.')); this.load(); },
    });
  }

  ready() { return !!this.config?.enabled && this.config.lastTestStatus === 'SUCCESS'; }
  private populate(config: EmailProviderConfig | null) {
    const email = config?.fromEmail || '';
    this.form.reset({ providerType: config?.providerType || 'GMAIL_SMTP', host: config?.host || 'smtp.gmail.com', port: config?.port || 587, username: config?.username || '', password: '', tlsMode: config?.tlsMode || 'STARTTLS', fromEmail: email, fromName: config?.fromName || '', replyToEmail: config?.replyToEmail || '', enabled: config?.enabled || false });
    this.testForm.patchValue({ recipient: email }); this.applyProviderPreset(); this.form.markAsPristine();
  }
}
