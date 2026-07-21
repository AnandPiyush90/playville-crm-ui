import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { AuthService } from '../../auth.service';

export type BirthdayCatalogCategory = 'FOOD' | 'ADD_ON' | 'EXTRA';

export interface BirthdayPackage {
  id: number;
  packageCode: string;
  packageName: string;
  basePrice: string;
  includedKids: number;
  includedAdults: number;
  extraKidPrice: string;
  extraAdultPrice: string;
  includedDurationMinutes: number;
}

export interface BirthdayCatalogItem {
  branchConfigurationId?: number;
  id: number;
  itemCode?: string;
  category: BirthdayCatalogCategory;
  itemName: string;
  unitLabel: string;
  unitPrice: string;
  taxRate: string;
  skuId?: number;
  skuCode?: string;
  description?: string;
  inventoryMode?: 'NONE' | 'OPTIONAL' | 'REQUIRED';
  minimumOrderQuantity?: number;
  leadTimeDays?: number;
  active?: boolean;
  available?: boolean;
  reserveInventory?: boolean;
  availableQuantity?: number;
  baseUnitPrice?: string;
  branchPriceOverride?: string;
  displayNameOverride?: string;
}

export interface BirthdayDecorationPackage {
  id: number;
  packageCode: string;
  packageName: string;
  description?: string;
  price: string;
  taxRate: string;
  active: boolean;
}

export interface FoodBoxRequest {
  boxCount: number;
  components: Array<{ catalogItemId: number; quantityPerBox: string }>;
}

export interface BirthdayQuotePreviewRequest {
  packageId: number;
  partyDate?: string;
  kidsCount: number;
  adultsCount: number;
  kidsFoodBox?: FoodBoxRequest;
  adultsFoodBox?: FoodBoxRequest;
  addOns?: Array<{ catalogItemId: number; quantity: string }>;
  extras?: Array<{ catalogItemId: number; quantity: string }>;
  decorationPackageId?: number;
}

export interface BirthdayQuoteLine {
  category: string;
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
  lineTotal: string;
}

export interface BirthdayQuotePreview {
  packageId: number;
  packageName: string;
  includedKids: number;
  includedAdults: number;
  extraKids: number;
  extraAdults: number;
  lines: BirthdayQuoteLine[];
  subtotal: string;
  taxTotal: string;
  grandTotal: string;
}

export interface BirthdayBookingCreateRequest {
  customerId: number;
  kidId: number;
  partyDate: string;
  partySlotStart: string;
  quote: BirthdayQuotePreviewRequest;
  cakeOption?: string;
  advancePaid?: string;
  paymentMode?: 'Cash' | 'UPI' | 'Card' | 'Online';
  paymentReference?: string;
  notes?: string;
}

export interface BirthdayBookingCreated {
  id: number;
  partyDate: string;
  partySlotStart: string;
  partySlotEnd: string;
  totalAmount: string;
  balanceDue: string;
  status: string;
  inventoryReservationStatus?: 'NOT_REQUIRED' | 'RESERVED' | 'RELEASED' | 'CONSUMED';
}

export interface BirthdayBookingCalendarItem extends BirthdayBookingCreated {
  parentName?: string;
  kidName?: string;
  advancePaid?: string;
  paymentMode?: string;
  cakeOption?: string;
  notes?: string;
  actualKids?: number;
  actualAdults?: number;
  actualExtraMinutes?: number;
  completionNotes?: string;
}

export interface BirthdayInvoice {
  id: number;
  invoiceNumber: string;
  status: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
  payments: BirthdayInvoicePayment[];
}

export interface BirthdayInvoicePayment {
  id: number;
  paymentType: 'ADVANCE' | 'PAYMENT';
  paymentMode: 'CASH' | 'UPI' | 'CARD' | 'ONLINE';
  amount: string;
  providerReference?: string;
  status: string;
  paidAt: string;
}

export interface BirthdayBranchPolicy {
  branchId: number;
  extraKidPrice: string;
  extraAdultPrice: string;
  extraTime30MinPrice: string;
  enquiryCalendarEnabled: boolean;
  cancellationPolicyJson?: string;
  refundPolicyJson?: string;
  shareChannel?: string;
  shareSettingsJson?: string;
}

@Injectable({ providedIn: 'root' })
export class BirthdayBookingApiService {
  private readonly base = '/api/v1/birthday-bookings';

  constructor(private http: HttpClient, private auth: AuthService) {}

  listPackages() {
    return this.http.get<any>(`${this.base}/packages`, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayPackage[]>(response)));
  }

  listCatalog() {
    return this.http.get<any>(`${this.base}/catalog`, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayCatalogItem[]>(response)));
  }

  listCatalogConfiguration() { return this.http.get<any>(`${this.base}/catalog/configuration`, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayCatalogItem[]>(response))); }
  createCatalogItem(value: unknown) { return this.http.post<any>(`${this.base}/catalog/configuration`, value, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayCatalogItem>(response))); }
  updateCatalogItem(id: number, value: unknown) { return this.http.put<any>(`${this.base}/catalog/configuration/${id}`, value, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayCatalogItem>(response))); }
  configureBranchCatalogItem(id: number, value: unknown) { return this.http.put<any>(`${this.base}/catalog/configuration/${id}/branch`, value, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayCatalogItem>(response))); }

  listDecorationPackages() { return this.http.get<any>('/api/v1/birthday-decoration-packages', { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayDecorationPackage[]>(response))); }
  listAllDecorationPackages() { return this.http.get<any>('/api/v1/birthday-decoration-packages/all', { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayDecorationPackage[]>(response))); }
  createDecorationPackage(value: { packageCode: string; packageName: string; description?: string; price: string; taxRate: string; active?: boolean }) { return this.http.post<any>('/api/v1/birthday-decoration-packages', value, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayDecorationPackage>(response))); }
  updateDecorationPackage(id: number, value: { packageCode: string; packageName: string; description?: string; price: string; taxRate: string; active?: boolean }) { return this.http.put<any>(`/api/v1/birthday-decoration-packages/${id}`, value, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayDecorationPackage>(response))); }
  deactivateDecorationPackage(id: number) { return this.http.post<any>(`/api/v1/birthday-decoration-packages/${id}/deactivate`, {}, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayDecorationPackage>(response))); }

  previewQuote(request: BirthdayQuotePreviewRequest) {
    return this.http.post<any>(`${this.base}/quote-preview`, request, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayQuotePreview>(response)));
  }

  createEnquiry(request: BirthdayBookingCreateRequest) {
    return this.http.post<any>(this.base, request, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBookingCreated>(response)));
  }

  checkAvailability(partyDate: string, partySlotStart: string) {
    const params = new HttpParams().set('partyDate', partyDate).set('partySlotStart', partySlotStart);
    return this.http.get<any>(`${this.base}/availability`, { headers: this.headers(), params }).pipe(timeout(10000), map((response) => this.unwrap<{ available: boolean }>(response)));
  }

  listBookings(from: string, to: string) {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<any>(this.base, { headers: this.headers(), params }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBookingCalendarItem[]>(response)));
  }

  getBooking(bookingId: number) {
    return this.http.get<any>(`${this.base}/${bookingId}`, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBookingCalendarItem>(response)));
  }

  getBranchPolicy() { return this.http.get<any>('/api/v1/birthday-booking-policy', { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBranchPolicy>(response))); }
  updateBranchPolicy(policy: Partial<BirthdayBranchPolicy>) { return this.http.put<any>('/api/v1/birthday-booking-policy', policy, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBranchPolicy>(response))); }

  issueInvoice(bookingId: number) {
    return this.http.post<any>(`${this.base}/${bookingId}/invoice`, {}, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayInvoice>(response)));
  }

  getInvoice(bookingId: number) {
    return this.http.get<any>(`${this.base}/${bookingId}/invoice`, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayInvoice>(response)));
  }

  recordPayment(bookingId: number, payment: { paymentMode: 'CASH' | 'UPI' | 'CARD' | 'ONLINE'; amount: string; providerReference?: string }) {
    return this.http.post<any>(`${this.base}/${bookingId}/payments`, payment, { headers: this.headers().set('Idempotency-Key', crypto.randomUUID()) }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayInvoice>(response)));
  }

  updateStatus(bookingId: number, status: 'Enquiry' | 'Confirmed' | 'Completed' | 'Cancelled') {
    const params = new HttpParams().set('status', status);
    return this.http.patch<any>(`${this.base}/${bookingId}/status`, null, { headers: this.headers(), params }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBookingCalendarItem>(response)));
  }

  complete(bookingId: number, completion: { actualKids?: number; actualAdults?: number; actualExtraMinutes?: number; completionNotes?: string }) {
    return this.http.post<any>(`${this.base}/${bookingId}/complete`, completion, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBookingCalendarItem>(response)));
  }

  reschedule(bookingId: number, partyDate: string, partySlotStart: string) {
    return this.http.post<any>(`${this.base}/${bookingId}/reschedule`, { partyDate, partySlotStart }, { headers: this.headers() }).pipe(timeout(10000), map((response) => this.unwrap<BirthdayBookingCalendarItem>(response)));
  }

  invoiceDocumentUrl(invoiceId: number) { return `/api/v1/invoices/${invoiceId}/document`; }

  downloadInvoiceDocument(invoiceId: number) {
    return this.http.get(this.invoiceDocumentUrl(invoiceId), { headers: this.headers(), responseType: 'blob' }).pipe(timeout(20000));
  }

  private headers() {
    const token = this.auth.getToken();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  private unwrap<T>(response: any): T {
    if (response && typeof response === 'object' && 'data' in response && response.data !== response) return this.unwrap<T>(response.data);
    return response as T;
  }
}
