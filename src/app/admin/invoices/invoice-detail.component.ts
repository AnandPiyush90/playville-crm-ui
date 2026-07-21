import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';
import { ToastService } from '../../toast/toast.service';
import { InvoiceInventoryApiService, InvoiceResponse } from '../invoice-inventory-api.service';
import { finalize } from 'rxjs/operators';

@Component({
  selector: 'app-invoice-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, LoadingSpinnerComponent],
  templateUrl: './invoice-detail.component.html',
  styleUrls: ['./invoice-detail.component.scss'],
})
export class InvoiceDetailComponent implements OnInit {
  invoice?: InvoiceResponse;
  loading = false;
  sharingChannel?: 'EMAIL' | 'WHATSAPP';
  error = '';

  constructor(private route: ActivatedRoute, private api: InvoiceInventoryApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  load() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.error = 'Invalid invoice id.';
      return;
    }
    this.loading = true;
    this.api.getInvoice(id).subscribe({
      next: (invoice) => {
        this.invoice = invoice;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.error = apiErrorMessage(error, 'Unable to load invoice.');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  print() {
    if (!this.invoice) return;
    this.api.getInvoiceDocument(this.invoice.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const win = window.open(url, '_blank');
        win?.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
      },
      error: (error) => this.toast.error(apiErrorMessage(error, 'Unable to load invoice document.')),
    });
  }

  voidInvoice() {
    if (!this.invoice) return;
    const reason = window.prompt('Reason for voiding this invoice?')?.trim();
    if (!reason) return;
    this.api.voidInvoice(this.invoice.id, reason, this.newKey()).subscribe({
      next: (invoice) => {
        this.invoice = invoice;
        this.toast.success('Invoice voided.');
        this.cdr.detectChanges();
      },
      error: (error) => this.toast.error(apiErrorMessage(error, 'Unable to void invoice.')),
    });
  }

  share(channel: 'EMAIL' | 'WHATSAPP') {
    if (!this.invoice || this.sharingChannel) return;
    const isEmail = channel === 'EMAIL';
    const defaultDestination = isEmail ? this.invoice.customerEmail : this.invoice.customerPhone;
    const destination = window.prompt(
      isEmail ? 'Customer email address' : 'Customer WhatsApp number with country code',
      defaultDestination || '',
    )?.trim();
    if (!destination) return;
    this.sharingChannel = channel;
    this.api.shareInvoice(this.invoice.id, { channel, destination }, this.newKey()).pipe(
      finalize(() => { this.sharingChannel = undefined; this.cdr.detectChanges(); }),
    ).subscribe({
      next: () => this.toast.success(`Invoice sent by ${isEmail ? 'email' : 'WhatsApp'}.`),
      error: (error) => this.toast.error(apiErrorMessage(error, `Unable to send invoice by ${isEmail ? 'email' : 'WhatsApp'}.`)),
    });
  }

  recordPayment() {
    if (!this.invoice || Number(this.invoice.balanceDue) <= 0 || !['UNPAID', 'ISSUED', 'PARTIALLY_PAID'].includes(this.invoice.status)) return;
    const amount = window.prompt(`Amount to receive (pending: ${this.invoice.balanceDue})`)?.trim();
    if (!amount || Number(amount) <= 0) return;
    const mode = window.prompt('Payment mode: CASH, UPI, CARD, or ONLINE', 'UPI')?.trim().toUpperCase();
    if (!mode || !['CASH', 'UPI', 'CARD', 'ONLINE'].includes(mode)) {
      this.toast.error('Choose CASH, UPI, CARD, or ONLINE.');
      return;
    }
    const providerReference = mode === 'CASH' ? undefined : window.prompt('Payment reference / transaction ID')?.trim();
    if (mode !== 'CASH' && !providerReference) {
      this.toast.error('A payment reference is required for non-cash payments.');
      return;
    }
    this.api.recordInvoicePayment(this.invoice.id, { paymentMode: mode as any, amount, providerReference }, this.newKey()).subscribe({
      next: (invoice) => {
        this.invoice = invoice;
        this.toast.success('Payment recorded.');
        this.cdr.detectChanges();
      },
      error: (error) => this.toast.error(apiErrorMessage(error, 'Unable to record payment.')),
    });
  }

  cgst(value: string) { return Math.round((Number(value) / 2) * 100) / 100; }
  sgst(value: string) { return Math.round((Number(value) - this.cgst(value)) * 100) / 100; }

  private newKey() {
    return globalThis.crypto?.randomUUID?.() ?? `invoice-action-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}
