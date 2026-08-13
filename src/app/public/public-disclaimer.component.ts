import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CustomerService, DisclaimerView } from '../../customer.service';
import { apiErrorMessage } from '../../shared/form-validation';

@Component({
  selector: 'app-public-disclaimer',
  standalone: true,
  imports: [CommonModule, FormsModule],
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

  constructor(private route: ActivatedRoute, private svc: CustomerService, private sanitizer: DomSanitizer) {}

  ngOnInit() {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    if (!this.token) {
      this.loading = false;
      this.error = 'This disclaimer link is missing or invalid.';
      return;
    }
    this.svc.getPublicDisclaimer(this.token).subscribe({
      next: view => {
        this.view = view;
        this.content = this.sanitizer.bypassSecurityTrustHtml(view.contentHtml || '');
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.error = apiErrorMessage(err, 'This disclaimer link is invalid or has expired.');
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
      },
      error: err => {
        this.submitting = false;
        this.error = apiErrorMessage(err, 'Unable to save your consent.');
      },
    });
  }
}
