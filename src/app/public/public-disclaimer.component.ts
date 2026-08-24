import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CustomerService, DisclaimerView } from '../customer.service';
import { apiErrorMessage } from '../shared/form-validation';
import { NativeToggleDirective } from '../shared/native-toggle.directive';

@Component({
  selector: 'app-public-disclaimer',
  standalone: true,
  imports: [CommonModule, FormsModule, NativeToggleDirective],
  templateUrl: './public-disclaimer.component.html',
  styleUrls: ['./public-disclaimer.component.scss'],
})
export class PublicDisclaimerComponent implements OnInit {
  token = '';
  loading = true;
  submitting = false;
  error = '';
  done = false;
  view?: DisclaimerView;
  content?: SafeHtml;
  signerName = '';
  signerRelationship = 'FATHER';
  acceptedTerms = false;
  relationships = [
    { value: 'MOTHER', label: 'Mother' },
    { value: 'FATHER', label: 'Father' },
    { value: 'LEGAL_GUARDIAN', label: 'Legal guardian' },
    { value: 'OTHER', label: 'Other' },
  ];

  constructor(private route: ActivatedRoute, private svc: CustomerService, private sanitizer: DomSanitizer, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    if (!this.token) {
      this.loading = false;
      this.error = 'This disclaimer link is missing or invalid.';
      this.cdr.detectChanges();
      return;
    }
    this.svc.getPublicDisclaimer(this.token).subscribe({
      next: (view: DisclaimerView) => {
        this.view = view;
        this.content = this.sanitizer.bypassSecurityTrustHtml(view.contentHtml || '');
        this.loading = false;
        if (!view.contentHtml?.trim()) {
          this.error = 'This signing link opened, but the disclaimer text has not been published yet. Ask PlayVille staff to add the Conditions of Entry template.';
        }
        this.cdr.detectChanges();
      },
      error: (err: unknown) => {
        this.loading = false;
        this.error = apiErrorMessage(err, 'This disclaimer link is invalid or has expired.');
        this.cdr.detectChanges();
      },
    });
  }

  submit() {
    if (!this.signerName.trim() || !this.signerRelationship || !this.acceptedTerms) {
      this.error = 'Enter your name, relationship, and confirm that you have read the disclaimer.';
      return;
    }
    this.submitting = true;
    this.error = '';
    this.svc.acceptPublicDisclaimer(this.token, {
      signerName: this.signerName.trim(),
      signerRelationship: this.signerRelationship,
      confirmedReadAndAccepted: true,
    }).subscribe({
      next: () => {
        this.submitting = false;
        this.done = true;
        this.cdr.detectChanges();
      },
      error: (err: unknown) => {
        this.submitting = false;
        this.error = apiErrorMessage(err, 'Unable to save your consent.');
        this.cdr.detectChanges();
      },
    });
  }
}
