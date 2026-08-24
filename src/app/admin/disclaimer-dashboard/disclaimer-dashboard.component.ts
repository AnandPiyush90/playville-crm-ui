import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CrmApiService, DisclaimerAcceptanceRow } from '../crm-api.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';

@Component({
  selector: 'app-disclaimer-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, LoadingSpinnerComponent],
  templateUrl: './disclaimer-dashboard.component.html',
  styleUrls: ['./disclaimer-dashboard.component.scss'],
})
export class DisclaimerDashboardComponent implements OnInit {
  rows: DisclaimerAcceptanceRow[] = [];
  loading = false;
  error = '';
  search = '';
  methodFilter: 'ALL' | 'TABLET_SIGNATURE' | 'EMAIL_CONFIRMATION' = 'ALL';
  selected?: DisclaimerAcceptanceRow;

  constructor(private api: CrmApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.error = '';
    this.api.listDisclaimerAcceptances().subscribe({
      next: (rows) => {
        this.rows = Array.isArray(rows) ? rows : [];
        this.loading = false;
        if (this.selected) this.selected = this.rows.find((row) => row.id === this.selected?.id) || this.rows[0];
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.error = apiErrorMessage(err, 'Unable to load disclaimer records.');
        this.cdr.detectChanges();
      },
    });
  }

  filtered() {
    const query = this.search.trim().toLowerCase();
    return this.rows.filter((row) => {
      const method = row.acceptanceMethod || row.channel || '';
      if (this.methodFilter !== 'ALL' && method !== this.methodFilter) return false;
      if (!query) return true;
      return `${row.customerName || ''} ${row.signerName || ''} ${row.phone || ''} ${row.email || ''} ${row.childrenSummary || ''}`.toLowerCase().includes(query);
    });
  }

  methodLabel(row: DisclaimerAcceptanceRow) {
    const method = row.acceptanceMethod || row.channel || '';
    if (method === 'TABLET_SIGNATURE') return 'Tablet signature';
    if (method === 'EMAIL_CONFIRMATION') return 'Email consent';
    return method || 'Unknown';
  }

  relationshipLabel(value?: string) {
    return ({ MOTHER: 'Mother', FATHER: 'Father', LEGAL_GUARDIAN: 'Legal guardian', OTHER: 'Other' } as Record<string, string>)[value || ''] || value || '-';
  }
}
