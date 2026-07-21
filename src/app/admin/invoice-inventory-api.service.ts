import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { AuthService } from '../auth.service';

export type ProductType = 'RETAIL' | 'MEMBERSHIP' | 'SERVICE';
export type InvoiceLineType = 'RETAIL' | 'MEMBERSHIP' | 'SERVICE' | 'CHECKOUT_CHARGE';
export type InvoiceStatus = 'DRAFT' | 'UNPAID' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'VOIDED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'ONLINE';

export interface DraftInvoiceItemRequest {
  lineType: InvoiceLineType;
  skuId?: number;
  packageId?: number;
  quantity: number;
}

export interface PaymentRequest {
  paymentMode: PaymentMode;
  amount: string;
  providerReference?: string;
}

export interface InvoiceLineResponse {
  id: number;
  lineNumber: number;
  lineType: InvoiceLineType;
  productId?: number;
  skuId?: number;
  packageId?: number;
  purchaseId?: number;
  sessionsIncluded?: number;
  validityDays?: number;
  description: string;
  skuCode?: string;
  variantAttributes?: Record<string, string>;
  quantity: number;
  unitPrice: string;
  grossAmount: string;
  discountAmount: string;
  taxableAmount: string;
  taxRate: string;
  taxAmount: string;
  lineTotal: string;
  availableQuantity?: number;
  availableAtBranch?: boolean;
  returnedQuantity?: number;
}

export interface InvoiceResponse {
  id: number;
  invoiceNumber?: string;
  branchId?: number;
  customerId?: number;
  checkinId?: number;
  birthdayBookingId?: number;
  status: InvoiceStatus;
  version: number;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  invoiceType?: string;
  purchaseId?: number;
  branchCode?: string;
  issuedByStaffName?: string;
  sellerLegalName?: string;
  sellerAddress?: string;
  sellerPhone?: string;
  sellerEmail?: string;
  sellerGstin?: string;
  sellerPan?: string;
  sellerTaxState?: string;
  sellerTaxStateCode?: string;
  terms?: string;
  footer?: string;
  notes?: string;
  voidReason?: string;
  invoiceDate?: string;
  items: InvoiceLineResponse[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  roundingAdjustment: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
  membershipResult?: unknown;
  checkoutResult?: unknown;
  createdAt?: string;
  staffName?: string;
  payments?: Array<{ id: number; paymentType: string; paymentMode: PaymentMode; amount: string; providerReference?: string; status: string; paidAt?: string }>;
}

export interface ProductSearchItem {
  id: number;
  productId?: number;
  productName?: string;
  name?: string;
  skuId?: number;
  skuCode?: string;
  barcode?: string;
  productType?: ProductType;
  sellingPrice?: string;
  availableQuantity?: number;
  active?: boolean;
  variantAttributes?: Record<string, string>;
  packageId?: number;
}

export interface ProductResponse {
  id: number;
  productCode: string;
  name: string;
  productName?: string;
  description?: string;
  categoryId?: number;
  categoryName?: string;
  productType: ProductType;
  active?: boolean;
  inventoryTracked?: boolean;
  trackInventory?: boolean;
  skus?: SkuResponse[];
}

export interface SkuResponse {
  id: number;
  skuCode: string;
  barcode?: string;
  sellingPrice?: string;
  salePrice?: string;
  defaultSalePrice?: string;
  defaultCostPrice?: string;
  taxProfileId?: number;
  availableQuantity?: number;
  availableAtBranch?: boolean;
  unitOfMeasure?: string;
  taxProfile?: string;
  hasExpiry?: boolean;
  active?: boolean;
}

export interface CategoryResponse { id: number; categoryCode: string; categoryName: string; parentId?: number; displayOrder?: number; active: boolean; }
export interface TaxProfileResponse { id: number; taxCode: string; taxName: string; hsnSacCode?: string; ratePercent: number; priceIncludesTax: boolean; }

export interface StockRow {
  skuId: number;
  skuCode?: string;
  productName?: string;
  variantLabel?: string;
  categoryName?: string;
  onHand?: number;
  reserved?: number;
  available?: number;
  reorderLevel?: number;
  nearestExpiry?: string;
  state?: string;
}

export interface SupplierResponse {
  id: number;
  supplierName: string;
  phone?: string;
  email?: string;
  taxNumber?: string;
  active: boolean;
}

export interface StockReceiptResponse {
  id: number;
  supplierId?: number;
  supplierName?: string;
  supplierInvoiceReference?: string;
  receivedAt: string;
  notes?: string;
  batchIds: number[];
}

export interface TransferResponse {
  id: number;
  transferNumber?: string;
  sourceBranchId?: number;
  destinationBranchId?: number;
  status?: string;
  notes?: string;
  createdAt?: string;
  dispatchedAt?: string;
  receivedAt?: string;
  items?: Array<{ id: number; skuId: number; skuCode?: string; batchId?: number; requestedQuantity: number; dispatchedQuantity: number; receivedQuantity: number; varianceReason?: string }>;
}

@Injectable({ providedIn: 'root' })
export class InvoiceInventoryApiService {
  private readonly base = '/api/v1';

  constructor(private http: HttpClient, private auth: AuthService) {}

  private authHeaders(extra?: Record<string, string>) {
    const token = this.auth.getToken();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    return Object.entries(extra ?? {}).reduce((next, [key, value]) => next.set(key, value), headers);
  }

  private unwrap<T>(response: any): T {
    if (!response || typeof response !== 'object') return response;
    if ('data' in response && response.data !== response) return this.unwrap<T>(response.data);
    return response as T;
  }

  private params(filters: Record<string, unknown>) {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    });
    return params;
  }

  private get<T>(url: string, filters: Record<string, unknown> = {}) {
    return this.http
      .get<any>(`${this.base}${url}`, { headers: this.authHeaders(), params: this.params(filters) })
      .pipe(timeout(10000), map((response) => this.unwrap<T>(response)));
  }

  private post<T>(url: string, body: unknown, idempotencyKey?: string) {
    const extra = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    return this.http
      .post<any>(`${this.base}${url}`, body, { headers: this.authHeaders(extra) })
      .pipe(timeout(10000), map((response) => this.unwrap<T>(response)));
  }

  private put<T>(url: string, body: unknown, version?: number) {
    const extra = version !== undefined ? { 'If-Match': String(version) } : undefined;
    return this.http
      .put<any>(`${this.base}${url}`, body, { headers: this.authHeaders(extra) })
      .pipe(timeout(10000), map((response) => this.unwrap<T>(response)));
  }

  private patch<T>(url: string, body: unknown = {}) {
    return this.http.patch<any>(`${this.base}${url}`, body, { headers: this.authHeaders() }).pipe(timeout(10000), map((response) => this.unwrap<T>(response)));
  }

  private delete<T>(url: string) {
    return this.http.delete<any>(`${this.base}${url}`, { headers: this.authHeaders() }).pipe(timeout(10000), map((response) => this.unwrap<T>(response)));
  }

  createDraft(request: { customerId?: number; checkinId?: number }) { return this.post<InvoiceResponse>('/invoices', request); }
  createCheckoutDraft(checkinId: number) { return this.post<InvoiceResponse>(`/invoices/checkout-draft/${checkinId}`, {}); }
  searchInvoices(filters: Record<string, unknown>) { return this.get<any>('/invoices', filters); }
  getInvoice(id: number) { return this.get<InvoiceResponse>(`/invoices/${id}`); }
  replaceItems(id: number, items: DraftInvoiceItemRequest[], version: number) { return this.put<InvoiceResponse>(`/invoices/${id}/items`, { items, version }, version); }
  finalizeInvoice(id: number, request: { payments: PaymentRequest[]; completeCheckout?: boolean; checkoutNotes?: string }, version: number, idempotencyKey: string) { return this.post<InvoiceResponse>(`/invoices/${id}/finalize`, { ...request, version }, idempotencyKey); }
  recordInvoicePayment(id: number, request: { paymentMode: PaymentMode; amount: string; providerReference?: string }, idempotencyKey: string) { return this.post<InvoiceResponse>(`/invoices/${id}/payments`, request, idempotencyKey); }
  voidInvoice(id: number, reason: string, idempotencyKey: string) { return this.post<InvoiceResponse>(`/invoices/${id}/void`, { reason }, idempotencyKey); }
  createReturn(id: number, request: unknown, idempotencyKey: string) { return this.post<InvoiceResponse>(`/invoices/${id}/returns`, request, idempotencyKey); }
  shareInvoice(id: number, request: unknown, idempotencyKey: string) { return this.post<void>(`/invoices/${id}/share`, request, idempotencyKey); }
  getInvoiceDocument(id: number) {
    return this.http.get(`${this.base}/invoices/${id}/document`, { headers: this.authHeaders(), responseType: 'blob' }).pipe(timeout(10000));
  }

  searchProducts(filters: Record<string, unknown>) { return this.get<any>('/products', filters); }
  getProduct(id: number) { return this.get<ProductResponse>(`/products/${id}`); }
  getCategories(includeInactive = false) { return this.get<CategoryResponse[]>('/product-categories', { includeInactive }); }
  createCategory(request: unknown) { return this.post<CategoryResponse>('/product-categories', request); }
  updateCategory(id: number, request: unknown) { return this.put<CategoryResponse>(`/product-categories/${id}`, request); }
  deactivateCategory(id: number) { return this.delete<CategoryResponse>(`/product-categories/${id}`); }
  reactivateCategory(id: number) { return this.patch<CategoryResponse>(`/product-categories/${id}/reactivate`); }
  getTaxProfiles() { return this.get<TaxProfileResponse[]>('/tax-profiles'); }
  createProduct(request: unknown) { return this.post<ProductResponse>('/products', request); }
  updateProduct(id: number, request: unknown) { return this.put<ProductResponse>(`/products/${id}`, request); }
  deactivateProduct(id: number) { return this.delete<ProductResponse>(`/products/${id}`); }
  reactivateProduct(id: number) { return this.patch<ProductResponse>(`/products/${id}/reactivate`); }
  configureBranchSku(id: number, request: unknown) { return this.put<SkuResponse>(`/branch-skus/${id}`, request); }

  searchStock(filters: Record<string, unknown>) { return this.get<any>('/inventory/stock', filters); }
  getSkuMovements(skuId: number, filters: Record<string, unknown>) { return this.get<any>(`/inventory/skus/${skuId}/movements`, filters); }
  createReceipt(payload: unknown, idempotencyKey: string) { return this.post<any>('/inventory/receipts', payload, idempotencyKey); }
  searchReceipts(filters: Record<string, unknown>) { return this.get<any>('/inventory/receipts', filters); }
  getReceipt(id: number) { return this.get<StockReceiptResponse>(`/inventory/receipts/${id}`); }
  createAdjustment(payload: unknown, idempotencyKey: string) { return this.post<any>('/inventory/adjustments', payload, idempotencyKey); }
  searchTransfers(filters: Record<string, unknown>) { return this.get<any>('/stock-transfers', filters); }
  createTransfer(payload: unknown, idempotencyKey: string) { return this.post<TransferResponse>('/stock-transfers', payload, idempotencyKey); }
  getTransfer(id: number) { return this.get<TransferResponse>(`/stock-transfers/${id}`); }
  updateTransfer(id: number, payload: unknown) { return this.put<TransferResponse>(`/stock-transfers/${id}`, payload); }
  deleteTransfer(id: number) { return this.delete<void>(`/stock-transfers/${id}`); }
  dispatchTransfer(id: number, idempotencyKey: string) { return this.post<TransferResponse>(`/stock-transfers/${id}/dispatch`, {}, idempotencyKey); }
  receiveTransfer(id: number, payload: unknown, idempotencyKey: string) { return this.post<TransferResponse>(`/stock-transfers/${id}/receive`, payload, idempotencyKey); }

  getSuppliers(includeInactive = false) { return this.get<SupplierResponse[]>('/inventory/suppliers', { includeInactive }); }
  getSupplier(id: number) { return this.get<SupplierResponse>(`/inventory/suppliers/${id}`); }
  createSupplier(payload: unknown) { return this.post<SupplierResponse>('/inventory/suppliers', payload); }
  updateSupplier(id: number, payload: unknown) { return this.put<SupplierResponse>(`/inventory/suppliers/${id}`, payload); }
  deactivateSupplier(id: number) { return this.delete<void>(`/inventory/suppliers/${id}`); }
  reactivateSupplier(id: number) { return this.patch<SupplierResponse>(`/inventory/suppliers/${id}/reactivate`); }

  getSalesReport(filters: Record<string, unknown>) { return this.get<any>('/reports/sales', filters); }
  getInventoryReport(filters: Record<string, unknown>) { return this.get<any>('/reports/inventory', filters); }
}
