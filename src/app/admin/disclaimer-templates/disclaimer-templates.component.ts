import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { finalize } from 'rxjs/operators';
import { CrmApiService, DisclaimerTemplateView } from '../crm-api.service';
import { ToastService } from '../../toast/toast.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';

@Component({
  selector: 'app-disclaimer-templates',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LoadingSpinnerComponent],
  templateUrl: './disclaimer-templates.component.html',
  styleUrls: ['./disclaimer-templates.component.scss'],
})
export class DisclaimerTemplatesComponent implements OnInit {
  templates: DisclaimerTemplateView[] = [];
  loading = false;
  saving = false;
  error = '';
  editingId?: number;
  preview?: SafeHtml;
  form = new FormBuilder().nonNullable.group({
    templateCode: ['PLAYVILLE_CONDITIONS_OF_ENTRY', Validators.required],
    version: ['1.0', Validators.required],
    title: ['PlayVille Conditions of Entry', Validators.required],
    contentHtml: ['', Validators.required],
  });

  constructor(private api: CrmApiService, private toast: ToastService, private sanitizer: DomSanitizer, private cdr: ChangeDetectorRef) {
    this.form.controls.contentHtml.valueChanges.subscribe((html) => this.updatePreview(html));
  }

  ngOnInit() {
    this.load();
    this.loadSample(false);
  }

  load() {
    this.loading = true;
    this.api.listDisclaimerTemplates().subscribe({
      next: (rows) => {
        this.templates = Array.isArray(rows) ? rows : [];
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.error = apiErrorMessage(err, 'Unable to load disclaimer templates.');
        this.cdr.detectChanges();
      },
    });
  }

  loadSample(overwrite = true) {
    this.api.getDisclaimerTemplateSample().subscribe({
      next: (sample) => {
        if (!overwrite && this.form.controls.contentHtml.value.trim()) return;
        this.form.patchValue({
          templateCode: sample.templateCode || 'PLAYVILLE_CONDITIONS_OF_ENTRY',
          version: this.editingId ? this.form.controls.version.value : (sample.version || '1.0'),
          title: sample.title || 'PlayVille Conditions of Entry',
          contentHtml: sample.contentHtml || '',
        });
        this.updatePreview(this.form.controls.contentHtml.value);
        this.cdr.detectChanges();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to load the PlayVille sample template.')),
    });
  }

  edit(template: DisclaimerTemplateView) {
    if (template.status !== 'DRAFT') {
      this.toast.error('Published templates cannot be edited. Create a new draft from it first.');
      return;
    }
    this.editingId = template.id;
    this.form.patchValue({
      templateCode: template.templateCode || 'PLAYVILLE_CONDITIONS_OF_ENTRY',
      version: template.version || '1.0',
      title: template.title || '',
      contentHtml: template.contentHtml || '',
    });
    this.updatePreview(template.contentHtml || '');
    this.cdr.detectChanges();
  }

  resetEditor() {
    this.editingId = undefined;
    this.form.reset({
      templateCode: 'PLAYVILLE_CONDITIONS_OF_ENTRY',
      version: '1.0',
      title: 'PlayVille Conditions of Entry',
      contentHtml: '',
    });
    this.loadSample(true);
  }

  save(publish = false) {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Add a title and the disclaimer text before saving.');
      return;
    }
    this.saving = true;
    this.cdr.detectChanges();
    const payload = this.form.getRawValue();
    const request = this.editingId
      ? this.api.updateDisclaimerTemplate(this.editingId, payload)
      : this.api.createDisclaimerTemplate(payload);
    request.subscribe({
      next: (saved) => {
        this.editingId = saved.id;
        if (!publish) {
          this.saving = false;
          this.cdr.detectChanges();
          this.toast.success('Draft saved. Publish and activate it so tablet and email signing can show this text.');
          this.load();
          return;
        }
        this.api.publishDisclaimerTemplate(saved.id).pipe(finalize(() => { this.saving = false; this.cdr.detectChanges(); })).subscribe({
          next: () => {
            this.toast.success('Disclaimer published and activated for this branch.');
            this.resetEditor();
            this.load();
          },
          error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to publish the disclaimer.')),
        });
      },
      error: (err) => {
        this.saving = false;
        this.cdr.detectChanges();
        this.toast.error(apiErrorMessage(err, 'Unable to save the disclaimer template.'));
      },
    });
  }

  publish(template: DisclaimerTemplateView) {
    this.saving = true;
    this.api.publishDisclaimerTemplate(template.id).pipe(finalize(() => { this.saving = false; this.cdr.detectChanges(); })).subscribe({
      next: () => {
        this.toast.success('Disclaimer published and activated.');
        this.load();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to publish the disclaimer.')),
    });
  }

  activate(template: DisclaimerTemplateView) {
    this.saving = true;
    this.api.activateDisclaimerTemplate(template.id).pipe(finalize(() => { this.saving = false; this.cdr.detectChanges(); })).subscribe({
      next: () => {
        this.toast.success('This version is now the active disclaimer for the branch.');
        this.load();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to activate the disclaimer.')),
    });
  }

  copy(template: DisclaimerTemplateView) {
    this.saving = true;
    this.api.copyDisclaimerTemplate(template.id).pipe(finalize(() => { this.saving = false; this.cdr.detectChanges(); })).subscribe({
      next: (draft) => {
        this.toast.success('A new draft was created from this version. Edit it, then publish.');
        this.edit(draft);
        this.load();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to copy this disclaimer.')),
    });
  }

  private updatePreview(html: string) {
    this.preview = this.sanitizer.bypassSecurityTrustHtml(html || '<p class="empty">The signed page will show this text.</p>');
  }
}
