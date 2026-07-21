import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { CustomerDto, CustomerService, CustomerSummaryDto } from '../../customer.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { ToastService } from '../../toast/toast.service';
import { apiErrorMessage, controlError } from '../../shared/form-validation';
import { BirthdayBookingApiService, BirthdayCatalogItem, BirthdayDecorationPackage, BirthdayInvoice, BirthdayQuotePreview, BirthdayQuotePreviewRequest, BirthdayPackage } from './birthday-booking-api.service';

interface FoodComponentDraft { catalogItemId: number | null; quantityPerBox: number; }
interface CatalogSelectionDraft { catalogItemId: number | null; quantity: number; }

@Component({
  selector: 'app-birthday-quote-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, LoadingSpinnerComponent],
  templateUrl: './birthday-quote-workspace.component.html',
  styleUrls: ['./birthday-quote-workspace.component.scss'],
})
export class BirthdayQuoteWorkspaceComponent implements OnInit {
  loading = true;
  calculating = false;
  saving = false;
  error = '';
  customers: CustomerSummaryDto[] = [];
  selectedCustomer?: CustomerDto;
  packages: BirthdayPackage[] = [];
  catalog: BirthdayCatalogItem[] = [];
  decorationPackages: BirthdayDecorationPackage[] = [];
  quote?: BirthdayQuotePreview;
  quoteOutOfDate = false;
  savedBookingId?: number;
  invoice?: BirthdayInvoice;
  issuingInvoice = false;
  slotAvailable?: boolean;
  checkingSlot = false;
  kidsFood: FoodComponentDraft[] = [{ catalogItemId: null, quantityPerBox: 1 }];
  adultsFood: FoodComponentDraft[] = [{ catalogItemId: null, quantityPerBox: 1 }];
  addOns: CatalogSelectionDraft[] = [];
  extras: CatalogSelectionDraft[] = [];

  form = new FormBuilder().group({
    customerId: [null as number | null, Validators.required],
    kidId: [null as number | null, Validators.required],
    partyDate: ['', Validators.required],
    partySlotStart: ['', Validators.required],
    kidsCount: [10, [Validators.required, Validators.min(0)]],
    adultsCount: [10, [Validators.required, Validators.min(0)]],
    packageId: [null as number | null, Validators.required],
    kidsBoxCount: [10, [Validators.required, Validators.min(0)]],
    adultsBoxCount: [10, [Validators.required, Validators.min(0)]],
    cakeOption: [''],
    decorationTheme: [''],
    decorationPackageId: [null as number | null],
    operationalNotes: [''],
    advancePaid: [0, [Validators.required, Validators.min(0)]],
    paymentMode: ['UPI' as 'Cash' | 'UPI' | 'Card' | 'Online'],
    paymentReference: [''],
  });

  constructor(private api: BirthdayBookingApiService, private customersApi: CustomerService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.watchQuoteInputs();
    forkJoin({ customers: this.customersApi.listCustomers(0, 100), packages: this.api.listPackages(), catalog: this.api.listCatalog(), decorations: this.api.listDecorationPackages() }).subscribe({
      next: ({ customers, packages, catalog, decorations }) => {
        this.customers = customers.content ?? [];
        this.packages = packages ?? [];
        this.catalog = catalog ?? [];
        this.decorationPackages = decorations ?? [];
        if (this.packages.length) this.form.controls.packageId.setValue(this.packages[0].id);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => { this.loading = false; this.error = apiErrorMessage(error, 'Unable to load birthday booking options.'); this.cdr.detectChanges(); },
    });
  }

  get foodItems() { return this.catalog.filter((item) => item.category === 'FOOD'); }
  get addOnItems() { return this.catalog.filter((item) => item.category === 'ADD_ON'); }
  get extraItems() { return this.catalog.filter((item) => item.category === 'EXTRA'); }

  loadCustomerKids() {
    this.selectedCustomer = undefined;
    this.form.controls.kidId.setValue(null);
    const customerId = this.form.controls.customerId.value;
    if (!customerId) return;
    this.customersApi.getCustomerById(customerId).subscribe({
      next: (customer) => { this.selectedCustomer = customer; this.cdr.detectChanges(); },
      error: (error) => this.toast.error(apiErrorMessage(error, 'Unable to load the customer’s children.')),
    });
  }

  addFoodRow(target: FoodComponentDraft[]) { target.push({ catalogItemId: null, quantityPerBox: 1 }); }
  removeFoodRow(target: FoodComponentDraft[], index: number) { if (target.length > 1) target.splice(index, 1); }
  addSelection(target: CatalogSelectionDraft[]) { target.push({ catalogItemId: null, quantity: 1 }); }
  removeSelection(target: CatalogSelectionDraft[], index: number) { target.splice(index, 1); }
  markQuoteDirty() { if (this.quote) this.quoteOutOfDate = true; }

  foodComponentTotal(row: FoodComponentDraft, boxCount: number | null) {
    return Math.max(0, Number(row.quantityPerBox) || 0) * Math.max(0, Number(boxCount) || 0);
  }
  catalogLabel(item: BirthdayCatalogItem) {
    const stock = item.reserveInventory ? ` · ${item.availableQuantity ?? 0} in stock` : '';
    const lead = item.leadTimeDays ? ` · ${item.leadTimeDays}d notice` : '';
    return `${item.itemName} · ₹${item.unitPrice}${stock}${lead}`;
  }

  get advanceForQuote() { return Math.max(0, Number(this.form.controls.advancePaid.value) || 0); }
  get pendingAfterAdvance() { return Math.max(0, this.quoteMoney(this.quote?.grandTotal) - this.advanceForQuote); }
  get advanceExceedsQuote() { return !!this.quote && this.advanceForQuote > this.quoteMoney(this.quote.grandTotal); }

  calculate() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.calculating = true;
    this.error = '';
    this.api.previewQuote(this.request()).subscribe({
      next: (quote) => { this.quote = quote; this.quoteOutOfDate = false; this.calculating = false; this.cdr.detectChanges(); },
      error: (error) => { this.calculating = false; this.error = apiErrorMessage(error, 'Unable to calculate the birthday quote.'); this.cdr.detectChanges(); },
    });
  }

  checkSlot() {
    const value = this.form.getRawValue();
    if (!value.partyDate || !value.partySlotStart) return;
    this.checkingSlot = true;
    this.api.checkAvailability(value.partyDate, value.partySlotStart).subscribe({
      next: (result) => { this.slotAvailable = result.available; this.checkingSlot = false; this.cdr.detectChanges(); },
      error: (error) => { this.checkingSlot = false; this.error = apiErrorMessage(error, 'Unable to check slot availability.'); this.cdr.detectChanges(); },
    });
  }

  saveEnquiry() {
    if (!this.quote || this.form.invalid || this.slotAvailable === false) { this.form.markAllAsTouched(); return; }
    const value = this.form.getRawValue();
    this.saving = true;
    this.error = '';
    this.api.createEnquiry({
      customerId: Number(value.customerId), kidId: Number(value.kidId), partyDate: value.partyDate ?? '', partySlotStart: value.partySlotStart ?? '', quote: this.request(), cakeOption: value.cakeOption || undefined, advancePaid: String(value.advancePaid ?? 0), paymentMode: value.paymentMode ?? 'UPI', paymentReference: value.paymentReference || undefined, notes: this.eventNotes(value.decorationTheme, value.operationalNotes),
    }).subscribe({
      next: (booking) => {
        this.saving = false;
        this.savedBookingId = booking.id;
        this.toast.success(`Birthday enquiry #${booking.id} saved. Total: ${booking.totalAmount}`);
        this.cdr.detectChanges();
      },
      error: (error) => { this.saving = false; this.error = apiErrorMessage(error, 'Unable to save the birthday enquiry.'); this.cdr.detectChanges(); },
    });
  }

  issueInvoice() {
    if (!this.savedBookingId) return;
    this.issuingInvoice = true;
    this.api.issueInvoice(this.savedBookingId).subscribe({
      next: (invoice) => { this.invoice = invoice; this.issuingInvoice = false; this.toast.success(`Invoice ${invoice.invoiceNumber} is ready.`); this.cdr.detectChanges(); },
      error: (error) => { this.issuingInvoice = false; this.error = apiErrorMessage(error, 'Unable to issue the birthday invoice.'); this.cdr.detectChanges(); },
    });
  }

  openInvoice() {
    if (!this.invoice) return;
    this.api.downloadInvoiceDocument(this.invoice.id).subscribe({
      next: (blob) => { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `playville-invoice-${this.invoice?.invoiceNumber ?? this.invoice?.id}.html`; link.click(); URL.revokeObjectURL(url); },
      error: (error) => { this.error = apiErrorMessage(error, 'Unable to download the invoice document.'); this.cdr.detectChanges(); },
    });
  }

  shareInvoice() {
    if (!this.invoice) return;
    const invoice = this.invoice;
    const name = `playville-invoice-${invoice.invoiceNumber ?? invoice.id}.html`;
    this.api.downloadInvoiceDocument(invoice.id).subscribe({
      next: async (blob) => {
        const file = new File([blob], name, { type: blob.type || 'text/html' });
        try {
          if (navigator.canShare?.({ files: [file] })) { await navigator.share({ title: `PlayVille invoice ${invoice.invoiceNumber}`, files: [file] }); return; }
          const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url);
          this.toast.success('Invoice downloaded. Attach it to your preferred sharing channel.');
        } catch { /* Closing the native share sheet is not an error. */ }
      },
      error: (error) => { this.error = apiErrorMessage(error, 'Unable to prepare the invoice for sharing.'); this.cdr.detectChanges(); },
    });
  }

  fieldError(name: string, label: string) { return controlError(this.form.get(name), label); }

  private request(): BirthdayQuotePreviewRequest {
    const value = this.form.getRawValue();
    return {
      packageId: Number(value.packageId), partyDate: value.partyDate || undefined, kidsCount: Number(value.kidsCount), adultsCount: Number(value.adultsCount), decorationPackageId: value.decorationPackageId ? Number(value.decorationPackageId) : undefined,
      kidsFoodBox: { boxCount: Number(value.kidsBoxCount), components: this.foodComponents(this.kidsFood) },
      adultsFoodBox: { boxCount: Number(value.adultsBoxCount), components: this.foodComponents(this.adultsFood) },
      addOns: this.selections(this.addOns), extras: this.selections(this.extras),
    };
  }

  private foodComponents(rows: FoodComponentDraft[]) { return rows.filter((row) => row.catalogItemId).map((row) => ({ catalogItemId: Number(row.catalogItemId), quantityPerBox: String(Math.max(1, Number(row.quantityPerBox) || 1)) })); }
  private selections(rows: CatalogSelectionDraft[]) { return rows.filter((row) => row.catalogItemId).map((row) => ({ catalogItemId: Number(row.catalogItemId), quantity: String(Math.max(1, Number(row.quantity) || 1)) })); }
  private eventNotes(decorationTheme: string | null, operationalNotes: string | null) { return [decorationTheme ? `Decoration/theme: ${decorationTheme}` : '', operationalNotes?.trim() || ''].filter(Boolean).join('\n'); }
  private quoteMoney(value: string | undefined) { const amount = Number(value); return Number.isFinite(amount) ? amount : 0; }

  private watchQuoteInputs() {
    [this.form.controls.kidsCount, this.form.controls.adultsCount, this.form.controls.packageId, this.form.controls.kidsBoxCount, this.form.controls.adultsBoxCount, this.form.controls.decorationPackageId]
      .forEach((control) => control.valueChanges.subscribe(() => this.markQuoteDirty()));
  }
}
