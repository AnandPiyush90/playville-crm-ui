import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormArray, FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { CustomerService, CustomerSummaryDto } from '../../customer.service';
import { CheckinResponse, CheckinService } from '../checkin/checkin.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';
import { ToastService } from '../../toast/toast.service';
import { DraftInvoiceItemRequest, InvoiceInventoryApiService, InvoiceResponse, PaymentMode, ProductSearchItem } from '../invoice-inventory-api.service';

@Component({
  selector: 'app-invoice-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, LoadingSpinnerComponent],
  templateUrl: './invoice-workspace.component.html',
  styleUrls: ['./invoice-workspace.component.scss'],
})
export class InvoiceWorkspaceComponent implements OnInit {
  private fb = inject(FormBuilder);
  customers: CustomerSummaryDto[] = [];
  activeCheckins: CheckinResponse[] = [];
  invoice?: InvoiceResponse;
  productResults: ProductSearchItem[] = [];
  loading = false;
  savingItems = false;
  finalizing = false;
  error = '';
  paymentError = '';
  productQuery = '';
  customerId?: number;
  checkinId?: number;
  finalized?: InvoiceResponse;
  checkoutFlow = false;
  checkoutNotes?: string;
  private finalizeKey = this.newKey();

  payments = this.fb.array([
    this.fb.group({
      mode: ['UPI' as PaymentMode, Validators.required],
      amount: ['', [Validators.required, Validators.min(0.01)]],
      providerReference: [''],
    }),
  ]);

  constructor(
    private api: InvoiceInventoryApiService,
    private customersApi: CustomerService,
    private checkinApi: CheckinService,
    private toast: ToastService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    const invoiceId = this.numberParam('invoiceId');
    this.customerId = this.numberParam('customerId');
    this.checkinId = this.numberParam('checkinId');
    this.checkoutFlow = this.route.snapshot.queryParamMap.get('completeCheckout') === 'true';
    this.checkoutNotes = this.route.snapshot.queryParamMap.get('checkoutNotes') || undefined;
    this.loadLookups();
    // A query-param flow already has its sale context. Otherwise staff select the
    // customer/check-in first, so opening this page does not create empty drafts.
    if (invoiceId) this.loadDraft(invoiceId);
    else if (this.customerId || this.checkinId) this.createDraft();
  }

  private loadDraft(invoiceId: number) {
    this.loading = true; this.error = '';
    this.api.getInvoice(invoiceId).subscribe({
      next: invoice => { if (invoice.status !== 'DRAFT') { this.router.navigate(['/admin/invoices', invoice.id]); return; } this.invoice = invoice; this.customerId = invoice.customerId; this.checkinId = invoice.checkinId; if (this.checkoutFlow) this.payments.at(0).patchValue({ amount: invoice.grandTotal }); this.loading = false; this.cdr.detectChanges(); },
      error: error => { this.error = apiErrorMessage(error, 'Unable to load invoice draft.'); this.loading = false; this.cdr.detectChanges(); },
    });
  }

  get paymentRows() {
    return this.payments;
  }

  createDraft() {
    this.loading = true;
    this.error = '';
    this.api.createDraft({ customerId: this.customerId, checkinId: this.checkinId }).subscribe({
      next: (invoice) => {
        this.invoice = invoice;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.error = apiErrorMessage(error, 'Unable to create invoice draft.');
        this.loading = false;
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }

  searchProducts() {
    const query = this.productQuery.trim();
    if (!query) {
      this.productResults = [];
      return;
    }
    this.api.searchProducts({ search: query, q: query, barcode: query }).subscribe({
      next: (result) => {
        const rows = this.asArray<ProductSearchItem>(result);
        this.productResults = rows;
        if (rows.length === 1 && rows[0].barcode === query) this.addProduct(rows[0]);
        this.cdr.detectChanges();
      },
      error: (error) => this.toast.error(apiErrorMessage(error, 'Unable to search products.')),
    });
  }

  addProduct(item: ProductSearchItem) {
    if (this.checkoutFlow) { this.toast.error('Visit items must be changed from the check-in screen.'); return; }
    if (!this.invoice) return;
    if (item.active === false || item.availableQuantity === 0) {
      this.toast.error('This item is not available for sale.');
      return;
    }
    const skuId = item.skuId ?? item.id;
    const lineType = item.productType === 'MEMBERSHIP' ? 'MEMBERSHIP' : item.productType === 'SERVICE' ? 'SERVICE' : 'RETAIL';
    const items = this.invoice.items.map((line) => ({ lineType: line.lineType, skuId: line.skuId, packageId: line.packageId, quantity: line.quantity }));
    items.push({ lineType, skuId, packageId: item.packageId, quantity: 1 });
    this.replaceItems(items);
  }

  changeQuantity(lineIndex: number, quantity: number) {
    if (this.checkoutFlow) return;
    if (!this.invoice) return;
    const items = this.invoice.items.map((line, index) => ({
      lineType: line.lineType,
      skuId: line.skuId,
      packageId: line.packageId,
      quantity: index === lineIndex ? quantity : line.quantity,
    })).filter((line) => line.quantity > 0);
    this.replaceItems(items);
  }

  quantityFromInput(value: string | number): number {
    const quantity = Number(value);
    return Number.isFinite(quantity) ? quantity : 0;
  }

  removeLine(lineIndex: number) {
    if (this.checkoutFlow) return;
    if (!this.invoice) return;
    this.replaceItems(this.invoice.items
      .filter((_, index) => index !== lineIndex)
      .map((line) => ({ lineType: line.lineType, skuId: line.skuId, packageId: line.packageId, quantity: line.quantity })));
  }

  addPayment() {
    this.payments.push(this.fb.group({ mode: ['UPI' as PaymentMode, Validators.required], amount: ['', [Validators.required, Validators.min(0.01)]], providerReference: [''] }));
  }

  removePayment(index: number) {
    if (this.payments.length > 1) this.payments.removeAt(index);
  }

  finalize() {
    this.paymentError = '';
    if (!this.invoice) { this.paymentError = 'Invoice details are not available. Return to checkout and try again.'; return; }
    if (this.payments.invalid || this.invoice.items.length === 0) {
      this.payments.markAllAsTouched();
      this.paymentError = this.invoice.items.length === 0 ? 'Add at least one visit item before collecting payment.' : 'Enter a valid payment amount.';
      return;
    }
    const payments = this.payments.getRawValue().map((payment: any) => ({
      paymentMode: payment.mode,
      amount: String(payment.amount),
      providerReference: payment.providerReference?.trim() || undefined,
    }));
    const missingReference = payments.some(payment => payment.paymentMode !== 'CASH' && !payment.providerReference);
    if (missingReference) { this.paymentError = 'Enter a transaction reference for UPI, card or online payments.'; return; }
    const paymentTotal = payments.reduce((total, payment) => total + Number(payment.amount || 0), 0);
    if (this.checkoutFlow && Math.abs(paymentTotal - Number(this.invoice.grandTotal)) > 0.005) {
      this.paymentError = `Full payment of ₹${Number(this.invoice.grandTotal).toFixed(2)} is required to complete checkout.`;
      return;
    }
    this.finalizing = true;
    this.api.finalizeInvoice(this.invoice.id, { payments, completeCheckout: this.checkoutFlow, checkoutNotes: this.checkoutNotes }, this.invoice.version, this.finalizeKey).subscribe({
      next: (invoice) => {
        this.finalized = invoice;
        this.invoice = invoice;
        this.finalizeKey = this.newKey();
        this.finalizing = false;
        this.toast.success(this.checkoutFlow ? 'Payment recorded and customer checked out.' : 'Invoice finalized.');
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.finalizing = false;
        this.error = apiErrorMessage(error, 'Unable to finalize invoice.');
        this.paymentError = this.error;
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }

  newSale() {
    this.finalized = undefined;
    this.invoice = undefined;
    this.customerId = undefined;
    this.checkinId = undefined;
    this.productQuery = '';
    this.productResults = [];
    this.payments.clear();
    this.addPayment();
    this.error = '';
    this.paymentError = '';
    this.cdr.detectChanges();
  }

  viewInvoice() {
    if (this.invoice) this.router.navigate(['/admin/invoices', this.invoice.id]);
  }

  private replaceItems(items: DraftInvoiceItemRequest[]) {
    if (!this.invoice) return;
    this.savingItems = true;
    this.api.replaceItems(this.invoice.id, items, this.invoice.version).subscribe({
      next: (invoice) => {
        this.invoice = invoice;
        this.savingItems = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.savingItems = false;
        this.error = apiErrorMessage(error, 'Unable to update invoice items.');
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }

  private loadLookups() {
    this.customersApi.listCustomers(0, 100).subscribe({
      next: (page) => {
        this.customers = page.content ?? [];
        this.cdr.detectChanges();
      },
      error: () => undefined,
    });
    this.checkinApi.getActiveCheckins().subscribe({
      next: (rows) => {
        this.activeCheckins = Array.isArray(rows) ? rows : [];
        this.cdr.detectChanges();
      },
      error: () => undefined,
    });
  }

  private numberParam(name: string): number | undefined {
    const value = Number(this.route.snapshot.queryParamMap.get(name));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }

  private asArray<T>(value: any): T[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    if (Array.isArray(value?.data)) return value.data;
    return [];
  }

  private newKey() {
    return globalThis.crypto?.randomUUID?.() ?? `invoice-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}
