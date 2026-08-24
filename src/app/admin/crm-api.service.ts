import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { AuthService } from '../auth.service';

export interface PackageResponse {
  id: number;
  packageName: string;
  sessionsPurchased: number;
  sessionsBonus?: number;
  sessionsTotal?: number;
  pricePerSession?: number;
  totalPrice: number;
  validityDays?: number;
  birthdayDiscountPct?: number;
  rechargeDiscountPct?: number;
  canUpgrade?: boolean;
  displayOrder?: number;
  active?: boolean;
}

export interface PackageRequest {
  packageName: string;
  sessionsPurchased: number;
  sessionsBonus?: number;
  pricePerSession: number;
  totalPrice: number;
  validityDays?: number;
  birthdayDiscountPct?: number;
  rechargeDiscountPct?: number;
  canUpgrade?: boolean;
  displayOrder?: number;
}

export interface PurchaseRequest {
  customerId: number;
  packageId: number;
  paymentMode: 'Cash' | 'UPI' | 'Card' | 'Online';
  paymentReference?: string;
  discountApplied?: number;
  notes?: string;
  sourceCheckinId?: number;
  sourceTrialEntitlementId?: number;
  purchaseContext?: 'DIRECT' | 'TRIAL_CHECKOUT' | 'FOLLOW_UP' | 'RECHARGE' | 'UPGRADE';
}

export interface PurchaseResponse {
  id: number;
  invoiceId?: number;
  invoiceNumber?: string;
  customerId: number;
  parentName?: string;
  phoneNumber?: string;
  packageId: number;
  packageName?: string;
  sessionsAdded?: number;
  amountPaid?: number;
  balanceBefore?: number;
  balanceAfter?: number;
  paymentMode?: string;
  createdAt?: string;
}

export interface TrialFunnelReport {
  issued?: number;
  checkedIn?: number;
  completed?: number;
  purchasedSameDay?: number;
  purchasedWithin7Days?: number;
  expiredOrNoShow?: number;
  declined?: number;
  conversionRate?: number;
}

export interface TrialConversionReportRow {
  customerId: number;
  parentName?: string;
  phoneNumber?: string;
  trialIssuedAt?: string;
  checkinAt?: string;
  checkoutAt?: string;
  outcome?: string;
  packageName?: string;
  amountPaid?: number;
  leadSource?: string;
  staffName?: string;
}

export type EnquiryStatus = 'NEW' | 'CONTACTED' | 'VISIT_SCHEDULED' | 'CONVERTED_TO_CUSTOMER' | 'LOST';
export type LeadSource = 'Walk_in' | 'Google' | 'Instagram' | 'Facebook' | 'Friend_Referral' | 'School' | 'Other';

export interface EnquiryRequest {
  parentName: string;
  phoneNumber: string;
  email?: string;
  leadSource?: LeadSource;
  childName?: string;
  childDob?: string;
  notes?: string;
}

export interface EnquiryResponse extends EnquiryRequest {
  id: number;
  status: EnquiryStatus;
  createdAt?: string;
  updatedAt?: string;
  convertedCustomerId?: number;
}

export interface DisclaimerTemplateView {
  id: number;
  status: string;
  templateCode?: string;
  version?: string;
  title?: string;
  contentHtml?: string;
}

export interface DisclaimerAcceptanceRow {
  id: number;
  acceptanceId?: number;
  status?: string;
  title?: string;
  version?: string;
  signerName?: string;
  signerRelationship?: string;
  acceptedAt?: string;
  customerId?: number;
  customerName?: string;
  phone?: string;
  email?: string;
  acceptanceMethod?: string;
  channel?: string;
  signatureDataUrl?: string;
  childrenSummary?: string;
  hasSignature?: boolean;
  evidenceSha256?: string;
}

export interface BranchDto {
  id: number;
  branchCode: string;
  branchName: string;
  invoiceLegalName?: string;
  address?: string;
  city?: string;
  phone?: string;
  alternatePhone?: string;
  timezone?: string;
  openTime?: string;
  closeTime?: string;
  closedDay?: string;
  notificationEmail?: string;
  gstin?: string;
  panNumber?: string;
  taxState?: string;
  taxStateCode?: string;
  invoicePrefix?: string;
  settlementRate?: number;
  invoiceTerms?: string;
  invoiceFooter?: string;
  emailSharingEnabled?: boolean;
  invoiceFromEmail?: string;
  invoiceReplyToEmail?: string;
  whatsappSharingEnabled?: boolean;
  whatsappPhoneNumberId?: string;
  whatsappInvoiceTemplateName?: string;
  whatsappLanguageCode?: string;
  disclaimerRequiredForPhysicalVisit?: boolean;
  tabletSignatureEnabled?: boolean;
  emailConfirmationEnabled?: boolean;
  disclaimerEmailLinkTtlHours?: number;
  disclaimerResignOnNewVersion?: boolean;
  activeDisclaimerTemplateId?: number | null;
  active?: boolean;
}

export interface StaffDto {
  id: number;
  branchId?: number;
  branchCode?: string;
  fullName: string;
  email?: string;
  phone?: string;
  username: string;
  role?: string;
  active?: boolean;
}

export interface CreateStaffRequest {
  fullName: string;
  email?: string;
  phone?: string;
  username: string;
  password: string;
  role?: 'admin' | 'manager' | 'staff';
}

export interface BirthdayBookingRequest {
  customerId: number;
  kidId: number;
  partyDate: string;
  partySlotStart: string;
  expectedGuests?: number;
  cakeOption?: string;
  foodBoxesCount?: number;
  baseAmount?: number;
  discountPct?: number;
  advancePaid?: number;
  paymentMode?: 'Cash' | 'UPI' | 'Card' | 'Online';
  paymentReference?: string;
  notes?: string;
}

export interface SchoolTripRequest {
  schoolName: string;
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  tripDate: string;
  slotStart: string;
  slotEnd: string;
  expectedKids?: number;
  pricePerKid?: number;
  totalAmount?: number;
  advancePaid?: number;
  paymentMode?: 'Cash' | 'UPI' | 'Card' | 'Online';
  paymentReference?: string;
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class CrmApiService {
  private readonly base = '/api/v1';

  constructor(private http: HttpClient, private auth: AuthService) {}

  private authHeaders() {
    const token = this.auth.getToken();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  private unwrap<T>(response: any): T {
    if (!response || typeof response !== 'object') return response;
    if ('data' in response && response.data !== response) return this.unwrap<T>(response.data);
    return response as T;
  }

  private get<T>(url: string, params?: HttpParams) {
    return this.http.get<any>(`${this.base}${url}`, { headers: this.authHeaders(), params }).pipe(timeout(10000), map((r) => this.unwrap<T>(r)));
  }

  private post<T>(url: string, body: unknown) {
    return this.http.post<any>(`${this.base}${url}`, body, { headers: this.authHeaders() }).pipe(timeout(10000), map((r) => this.unwrap<T>(r)));
  }

  private postWithIdempotency<T>(url: string, body: unknown, idempotencyKey: string) {
    return this.http.post<any>(`${this.base}${url}`, body, { headers: this.authHeaders().set('Idempotency-Key', idempotencyKey) })
      .pipe(timeout(10000), map((r) => this.unwrap<T>(r)));
  }

  private put<T>(url: string, body: unknown) {
    return this.http.put<any>(`${this.base}${url}`, body, { headers: this.authHeaders() }).pipe(timeout(10000), map((r) => this.unwrap<T>(r)));
  }

  private patch<T>(url: string, body: unknown = null, params?: HttpParams) {
    return this.http.patch<any>(`${this.base}${url}`, body, { headers: this.authHeaders(), params }).pipe(timeout(10000), map((r) => this.unwrap<T>(r)));
  }

  private delete<T>(url: string) {
    return this.http.delete<any>(`${this.base}${url}`, { headers: this.authHeaders() }).pipe(timeout(10000), map((r) => this.unwrap<T>(r)));
  }

  listPackages() { return this.get<PackageResponse[]>('/packages'); }
  listAllPackages() { return this.get<PackageResponse[]>('/packages/all'); }
  createPackage(payload: PackageRequest) { return this.post<PackageResponse>('/packages', payload); }
  updatePackage(id: number, payload: PackageRequest) { return this.put<PackageResponse>(`/packages/${id}`, payload); }
  deactivatePackage(id: number) { return this.delete<void>(`/packages/${id}`); }
  reactivatePackage(id: number) { return this.patch<PackageResponse>(`/packages/${id}/reactivate`); }

  listPurchases(page = 0, size = 20) {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.get<any>('/purchases', params);
  }
  createPurchase(payload: PurchaseRequest, idempotencyKey: string) { return this.postWithIdempotency<PurchaseResponse>('/purchases', payload, idempotencyKey); }
  customerPurchaseHistory(customerId: number) { return this.get<PurchaseResponse[]>(`/purchases/customer/${customerId}`); }

  getTrialFunnel(filters: { from?: string; to?: string; branchId?: number; staffId?: number; leadSource?: string; campaignCode?: string } = {}) {
    let params = new HttpParams();
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.staffId) params = params.set('staffId', filters.staffId);
    if (filters.leadSource) params = params.set('leadSource', filters.leadSource);
    if (filters.campaignCode) params = params.set('campaignCode', filters.campaignCode);
    return this.get<TrialFunnelReport>('/reports/trial-funnel', params);
  }

  getTrialConversions(filters: { from?: string; to?: string; branchId?: number; staffId?: number; leadSource?: string; campaignCode?: string; page?: number; size?: number } = {}) {
    let params = new HttpParams().set('page', filters.page ?? 0).set('size', filters.size ?? 50);
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.staffId) params = params.set('staffId', filters.staffId);
    if (filters.leadSource) params = params.set('leadSource', filters.leadSource);
    if (filters.campaignCode) params = params.set('campaignCode', filters.campaignCode);
    return this.get<any>('/reports/trial-conversions', params);
  }

  listEnquiries(status?: EnquiryStatus, search?: string) {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (search) params = params.set('search', search);
    return this.get<any>('/enquiries', params);
  }
  getEnquiry(id: number) { return this.get<EnquiryResponse>(`/enquiries/${id}`); }
  createEnquiry(payload: EnquiryRequest, idempotencyKey: string) {
    return this.postWithIdempotency<EnquiryResponse>('/enquiries', payload, idempotencyKey);
  }
  updateEnquiry(id: number, payload: EnquiryRequest) { return this.put<EnquiryResponse>(`/enquiries/${id}`, payload); }
  updateEnquiryStatus(id: number, status: EnquiryStatus) { return this.patch<EnquiryResponse>(`/enquiries/${id}/status`, { status }); }
  convertEnquiry(id: number) { return this.post<EnquiryResponse>(`/enquiries/${id}/convert`, {}); }

  listBranches() { return this.get<BranchDto[]>('/branches'); }
  getBranch(id: number) { return this.get<BranchDto>(`/branches/${id}`); }
  updateBranch(id: number, payload: Partial<BranchDto>) { return this.put<BranchDto>(`/branches/${id}`, payload); }
  listDisclaimerTemplates() { return this.get<DisclaimerTemplateView[]>('/disclaimer-templates'); }
  getDisclaimerTemplateSample() { return this.get<DisclaimerTemplateView>('/disclaimer-templates/library/default'); }
  createDisclaimerTemplate(payload: { templateCode: string; version: string; title: string; contentHtml: string }) {
    return this.post<DisclaimerTemplateView>('/disclaimer-templates', payload);
  }
  updateDisclaimerTemplate(id: number, payload: { templateCode: string; version: string; title: string; contentHtml: string }) {
    return this.put<DisclaimerTemplateView>(`/disclaimer-templates/${id}`, payload);
  }
  copyDisclaimerTemplate(id: number) { return this.post<DisclaimerTemplateView>(`/disclaimer-templates/${id}/new-draft`, {}); }
  publishDisclaimerTemplate(id: number) { return this.post<DisclaimerTemplateView>(`/disclaimer-templates/${id}/publish`, {}); }
  activateDisclaimerTemplate(id: number) { return this.post<DisclaimerTemplateView>(`/disclaimer-templates/${id}/activate`, {}); }
  listDisclaimerAcceptances() { return this.get<DisclaimerAcceptanceRow[]>('/disclaimer-acceptances'); }

  listStaff() { return this.get<StaffDto[]>('/staff'); }
  createStaff(payload: CreateStaffRequest) { return this.post<StaffDto>('/staff', payload); }
  deactivateStaff(id: number) { return this.delete<void>(`/staff/${id}`); }

  listBirthdayBookings(from?: string, to?: string) {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.get<any[]>('/birthday-bookings', params);
  }
  createBirthdayBooking(payload: BirthdayBookingRequest) { return this.post<any>('/birthday-bookings', payload); }
  updateBirthdayStatus(id: number, status: string) {
    return this.patch<any>(`/birthday-bookings/${id}/status`, null, new HttpParams().set('status', status));
  }

  listSchoolTrips(from?: string, to?: string) {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.get<any[]>('/school-trips', params);
  }
  createSchoolTrip(payload: SchoolTripRequest) { return this.post<any>('/school-trips', payload); }
  updateSchoolTripStatus(id: number, status: string, actualKids?: number) {
    let params = new HttpParams().set('status', status);
    if (actualKids !== undefined && actualKids !== null) params = params.set('actualKids', actualKids);
    return this.patch<any>(`/school-trips/${id}/status`, null, params);
  }
}
