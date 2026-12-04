import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';
import { InvoiceInventoryApiService, InvoiceResponse, InvoiceStatus, PaymentMode } from '../invoice-inventory-api.service';

@Component({
  selector: 'app-invoice-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, LoadingSpinnerComponent],
  templateUrl: './invoice-list.component.html',
  styleUrls: ['./invoice-list.component.scss'],
})
export class InvoiceListComponent implements OnInit {
  invoices: InvoiceResponse[] = [];
  loading = false;
  error = '';
  from = '';
  to = '';
  search = '';
  status: InvoiceStatus | '' = '';
  paymentMode: PaymentMode | '' = '';
  page = 0;
  size = 20;
  total = 0;
  totalPages = 1;
  statuses: InvoiceStatus[] = ['DRAFT', 'UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOIDED', 'PARTIALLY_REFUNDED', 'REFUNDED'];

  constructor(private api: InvoiceInventoryApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load(resetPage = true) {
    if (resetPage) this.page = 0;
    this.loading = true;
    this.error = '';
    this.api.searchInvoices({ from: this.from, to: this.to, search: this.search.trim(), status: this.status, paymentMode: this.paymentMode, page: this.page, size: this.size }).subscribe({
      next: (result) => {
        this.invoices = this.asArray(result);
        this.total = Number(result?.totalElements ?? result?.total ?? this.invoices.length);
        this.totalPages = Number(result?.totalPages ?? Math.max(1, Math.ceil(this.total / this.size)));
        if (this.page >= this.totalPages) this.page = Math.max(0, this.totalPages - 1);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.error = apiErrorMessage(error, 'Unable to load invoices.');
        this.invoices = [];
        this.total = 0;
        this.totalPages = 1;
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  nextPage() { if (this.page < this.totalPages - 1) { this.page += 1; this.load(false); } }
  previousPage() { if (this.page > 0) { this.page -= 1; this.load(false); } }

  private asArray(value: any): InvoiceResponse[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    if (Array.isArray(value?.data)) return value.data;
    return [];
  }
}
