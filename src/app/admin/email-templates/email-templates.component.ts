import { ChangeDetectorRef, Component, ElementRef, HostListener, OnInit, ViewChild, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { ToastService } from '../../toast/toast.service';
import { apiErrorMessage } from '../../shared/form-validation';
import { EmailTemplate, EmailTemplateApiService } from './email-template.service';

@Component({
  selector: 'app-email-templates',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LoadingSpinnerComponent],
  templateUrl: './email-templates.component.html',
  styleUrls: ['./email-templates.component.scss'],
})
export class EmailTemplatesComponent implements OnInit {
  private fb = inject(FormBuilder);
  @ViewChild('subjectInput') subjectInput?: ElementRef<HTMLInputElement>;
  @ViewChild('bodyInput') bodyInput?: ElementRef<HTMLTextAreaElement>;
  templates: EmailTemplate[] = [];
  openKey = '';
  loading = true;
  saving = false;
  resetting = false;
  error = '';
  activeField: 'subject' | 'bodyText' = 'bodyText';
  form = this.fb.group({
    subject: ['', [Validators.required, Validators.maxLength(300)]],
    bodyText: ['', [Validators.required, Validators.maxLength(10000)]],
  });

  constructor(private api: EmailTemplateApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load(preferredKey?: string) {
    this.loading = true; this.error = ''; this.cdr.detectChanges();
    this.api.list().subscribe({
      next: rows => {
        this.templates = Array.isArray(rows) ? rows : [];
        this.loading = false;
        const key = preferredKey || this.openKey || this.templates[0]?.key || '';
        if (key) this.open(key, true);
        this.cdr.detectChanges();
      },
      error: err => { this.loading = false; this.error = apiErrorMessage(err, 'Unable to load email templates.'); this.toast.error(this.error); this.cdr.detectChanges(); },
    });
  }

  open(key: string, force = false) {
    if (key === this.openKey && !force) { if (!this.form.dirty || confirm('Discard your unsaved changes and close this template?')) this.openKey = ''; return; }
    if (!force && this.form.dirty && !confirm('Discard your unsaved changes and open another template?')) return;
    const template = this.templates.find(item => item.key === key); if (!template) return;
    this.openKey = key; this.form.reset({ subject: template.subject, bodyText: template.bodyText }); this.activeField = 'bodyText';
  }

  current() { return this.templates.find(item => item.key === this.openKey); }

  save() {
    const template = this.current(); if (!template || this.form.invalid || this.unknownVariables().length) { this.form.markAllAsTouched(); return; }
    const value = this.form.getRawValue(); this.saving = true; this.error = '';
    this.api.save(template.key, { subject: value.subject?.trim() || '', bodyText: value.bodyText?.trim() || '', version: template.version }).subscribe({
      next: saved => { this.replace(saved); this.form.reset({ subject: saved.subject, bodyText: saved.bodyText }); this.saving = false; this.toast.success(`${saved.name} saved.`); this.cdr.detectChanges(); },
      error: err => { this.saving = false; this.error = apiErrorMessage(err, 'Unable to save the email template.'); this.toast.error(this.error); this.cdr.detectChanges(); },
    });
  }

  reset() {
    const template = this.current(); if (!template || !template.customized) return;
    if (!confirm(`Reset ${template.name} to the PlayVille default? Your custom wording will be removed.`)) return;
    this.resetting = true;
    this.api.reset(template.key).subscribe({
      next: reset => { this.replace(reset); this.form.reset({ subject: reset.subject, bodyText: reset.bodyText }); this.resetting = false; this.toast.success(`${reset.name} reset to default.`); this.cdr.detectChanges(); },
      error: err => { this.resetting = false; this.error = apiErrorMessage(err, 'Unable to reset the email template.'); this.toast.error(this.error); this.cdr.detectChanges(); },
    });
  }

  insertVariable(key: string) {
    const token = `{{${key}}}`; const control = this.form.controls[this.activeField];
    const element = this.activeField === 'subject' ? this.subjectInput?.nativeElement : this.bodyInput?.nativeElement;
    const value = control.value || ''; const start = element?.selectionStart ?? value.length; const end = element?.selectionEnd ?? start;
    control.setValue(`${value.slice(0, start)}${token}${value.slice(end)}`); control.markAsDirty();
    setTimeout(() => { element?.focus(); element?.setSelectionRange(start + token.length, start + token.length); });
  }

  previewSubject() { return this.renderPreview(this.form.controls.subject.value || ''); }
  previewBody() { return this.renderPreview(this.form.controls.bodyText.value || ''); }
  unknownVariables() {
    const allowed = new Set((this.current()?.variables || []).map(variable => variable.key)); const found = new Set<string>();
    const text = `${this.form.controls.subject.value || ''}\n${this.form.controls.bodyText.value || ''}`; for (const match of text.matchAll(/\{\{([A-Z][A-Z0-9_]*)}}/gi)) if (!allowed.has(match[1].toUpperCase())) found.add(match[1].toUpperCase());
    return [...found];
  }
  hasChanges() { return this.form.dirty; }
  trackByKey(_: number, item: EmailTemplate) { return item.key; }

  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { if (this.form.dirty) event.preventDefault(); }

  private renderPreview(text: string) { const values = new Map((this.current()?.variables || []).map(variable => [variable.key, variable.example])); return text.replace(/\{\{([A-Z][A-Z0-9_]*)}}/gi, (_, key) => values.get(String(key).toUpperCase()) ?? `{{${key}}}`); }
  private replace(template: EmailTemplate) { this.templates = this.templates.map(item => item.key === template.key ? template : item); }
}
