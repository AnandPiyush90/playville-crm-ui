import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { AuthService } from './auth.service';

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface CustomerSummaryDto {
  id: number;
  phoneNumber: string;
  parentName: string;
  globalSessionBalance?: number;
  currentPackageName?: string;
  totalVisits?: number;
  disclaimerAccepted?: boolean;
}

export interface KidDto {
  id: number;
  kidName: string;
  dob: string;
  ageInYears?: number;
  gender: string;
  specialNotes?: string;
  eligible?: boolean;
}

export interface CustomerDto {
  id: number;
  phoneNumber: string;
  parentName: string;
  email?: string;
  leadSource?: string;
  globalSessionBalance?: number;
  currentPackageName?: string;
  totalVisits?: number;
  disclaimerAccepted?: boolean;
  lifecycleStatus?: CustomerLifecycleStatus;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  marketingConsent?: boolean;
  kids?: KidDto[];
}

export type CustomerLifecycleStatus = 'REGISTERED' | 'TRIAL_ELIGIBLE' | 'TRIAL_ISSUED' | 'TRIAL_IN_PROGRESS' | 'TRIAL_COMPLETED' | 'CONVERTED' | 'FOLLOW_UP_REQUIRED' | 'INACTIVE';
export type VisitPurpose = 'COMPLIMENTARY_TRIAL' | 'BUY_PACKAGE_NOW' | 'REGISTRATION_ONLY';

export interface TrialEligibility {
  eligible: boolean;
  scope?: 'FAMILY' | 'CHILD';
  eligibleKidIds?: number[];
  reasonCode?: string;
  reason?: string;
  existingEntitlement?: CustomerEntitlement | null;
}

export interface CustomerEntitlement {
  id: number;
  customerId: number;
  kidIds?: number[];
  type: 'PAID_PACKAGE' | 'COMPLIMENTARY_TRIAL' | 'PROMOTIONAL' | 'MANUAL_COMP';
  status: 'ACTIVE' | 'RESERVED' | 'CONSUMED' | 'EXPIRED' | 'CANCELLED';
  sessionsGranted: number;
  sessionsRemaining: number;
  validFrom?: string;
  expiresAt?: string;
  campaignCode?: string;
}

export interface OnboardingCustomerRequest extends CreateCustomerRequest {
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  marketingConsent?: boolean;
  disclaimerVersion?: string;
  disclaimerAcceptanceId?: number;
}

export interface DisclaimerView {
  id: number;
  acceptanceId?: number;
  draftId?: number;
  status: string;
  title?: string;
  contentHtml?: string;
  signerName?: string;
  signerRelationship?: string;
  channel?: string;
  email?: string;
  expiresAt?: string;
  acceptedAt?: string;
  customerId?: number;
  customerName?: string;
  phone?: string;
  acceptanceMethod?: string;
  signatureDataUrl?: string;
  childrenSummary?: string;
  hasSignature?: boolean;
  version?: string;
}

export interface BranchDisclaimerConfig {
  disclaimerRequiredForPhysicalVisit: boolean;
  tabletSignatureEnabled: boolean;
  emailConfirmationEnabled: boolean;
  emailLinkTtlHours?: number;
  disclaimerResignOnNewVersion?: boolean;
  activeDisclaimerTemplateId?: number | null;
  activeDisclaimerTemplateTitle?: string | null;
  configurationReady?: boolean;
}

export interface CustomerOnboardingRequest {
  customer: OnboardingCustomerRequest;
  kids: CreateKidRequest[];
  visitPurpose: VisitPurpose;
  trial?: { campaignCode?: string; notes?: string };
}

export interface CustomerOnboardingResponse {
  customer: CustomerDto;
  kids: KidDto[];
  trialEligibility?: TrialEligibility;
  issuedEntitlement?: CustomerEntitlement;
  nextAction?: 'CHECK_IN' | 'PURCHASE' | 'CUSTOMER_DETAIL';
}

export interface UpdateCustomerRequest {
  parentName: string;
  phoneNumber: string;
  email?: string;
  leadSource?: string;
  disclaimerAccepted?: boolean;
}

export interface CreateKidRequest {
  kidName: string;
  dob: string;
  gender: string;
  specialNotes?: string;
}

export interface CreateCustomerRequest {
  phoneNumber: string;
  parentName: string;
  email?: string;
  leadSource?: string;
  disclaimerAccepted?: boolean;
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly base = '/api/v1';

  constructor(private http: HttpClient, private auth: AuthService) {}

  private authHeaders(): HttpHeaders {
    const token = this.auth.getToken();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  private unwrap<T>(response: any): T {
    if (!response || typeof response !== 'object') {
      return response;
    }
    if ('data' in response && response.data !== response) {
      return this.unwrap<T>(response.data);
    }
    return response;
  }

  private createIdempotencyKey(): string {
    return globalThis.crypto?.randomUUID?.() ?? `onboarding-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  listCustomers(page = 0, size = 20, search?: string): Observable<PagedResponse<CustomerSummaryDto>> {
    let params = new HttpParams().set('page', String(page)).set('size', String(size));
    if (search !== undefined && search !== null) params = params.set('search', search);
    return this.http.get<any>(`${this.base}/customers`, { params, headers: this.authHeaders() }).pipe(
      map((r) => {
        const payload = this.unwrap<any>(r);
        const pageData = payload?.content ? payload : payload?.data ? payload.data : payload;
        return {
          content: pageData?.content ?? pageData?.items ?? [],
          page: pageData?.page ?? 0,
          size: pageData?.size ?? size,
          totalElements: pageData?.totalElements ?? pageData?.total ?? 0,
          totalPages: pageData?.totalPages ?? 0,
          last: pageData?.last ?? true,
        };
      })
    );
  }

  createCustomer(payload: CreateCustomerRequest) {
    return this.http.post<any>(`${this.base}/customers`, payload, { headers: this.authHeaders() }).pipe(map((r) => this.unwrap<any>(r)));
  }

  getCustomerById(id: number) {
    return this.http.get<any>(`${this.base}/customers/${id}`, { headers: this.authHeaders() }).pipe(
      map((r) => {
        const payload = this.unwrap<any>(r);
        const customer = (payload?.customer ?? payload) as CustomerDto;
        if (!customer || typeof customer !== 'object' || customer.id == null) {
          throw new Error('Customer response was empty or invalid.');
        }
        return customer;
      })
    );
  }
  updateCustomer(id: number, payload: UpdateCustomerRequest) {
    return this.http.put<any>(`${this.base}/customers/${id}`, payload, { headers: this.authHeaders() }).pipe(map((r) => this.unwrap<any>(r)));
  }

  addKid(customerId: number, payload: CreateKidRequest) {
    return this.http.post<any>(`${this.base}/customers/${customerId}/kids`, payload, { headers: this.authHeaders() }).pipe(map((r) => this.unwrap<any>(r)));
  }

  getCustomerByPhone(phone: string) {
    return this.http.get<any>(`${this.base}/customers/phone/${encodeURIComponent(phone)}`, { headers: this.authHeaders() }).pipe(map((r) => this.unwrap<CustomerDto>(r)));
  }

  getTrialEligibility(customerId: number, kidIds?: number[]) {
    let params = new HttpParams();
    if (kidIds?.length) params = params.set('kidIds', kidIds.join(','));
    return this.http.get<any>(`${this.base}/customers/${customerId}/trial-eligibility`, { params, headers: this.authHeaders() }).pipe(map((r) => this.unwrap<TrialEligibility>(r)));
  }

  getCustomerEntitlements(customerId: number, status?: CustomerEntitlement['status'], type?: CustomerEntitlement['type']) {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (type) params = params.set('type', type);
    return this.http.get<any>(`${this.base}/customers/${customerId}/entitlements`, { params, headers: this.authHeaders() }).pipe(map((r) => this.unwrap<CustomerEntitlement[]>(r)));
  }

  onboardCustomer(payload: CustomerOnboardingRequest, idempotencyKey = this.createIdempotencyKey()) {
    const headers = this.authHeaders().set('Idempotency-Key', idempotencyKey);
    return this.http.post<any>(`${this.base}/customer-onboarding`, payload, { headers }).pipe(map((r) => this.unwrap<CustomerOnboardingResponse>(r)));
  }

  getDisclaimerConfig(): Observable<BranchDisclaimerConfig> {
    return this.http.get<any>(`${this.base}/branches/current/disclaimer-settings`, { headers: this.authHeaders() }).pipe(map(r => this.unwrap<BranchDisclaimerConfig>(r)));
  }

  createDisclaimerDraft(payload: { parentName: string; phoneNumber: string; email?: string; visitPurpose: VisitPurpose; children: CreateKidRequest[] }) {
    return this.http.post<any>(`${this.base}/customer-onboarding/drafts`, payload, { headers: this.authHeaders().set('Idempotency-Key', this.createIdempotencyKey()) }).pipe(map(r => this.unwrap<DisclaimerView>(r)));
  }

  /** Active published disclaimer text, preloaded so the signing screen opens instantly. */
  getActiveDisclaimer() {
    return this.http.get<any>(`${this.base}/branches/current/disclaimer-settings/active-template`, { headers: this.authHeaders() }).pipe(map(r => this.unwrap<DisclaimerView>(r)));
  }

  /** Creates the onboarding draft and tablet signing request in a single round trip. */
  startTabletSigning(payload: { parentName: string; phoneNumber: string; email?: string; visitPurpose: VisitPurpose; children: CreateKidRequest[] }) {
    return this.http.post<any>(`${this.base}/customer-onboarding/tablet-signing`, payload, { headers: this.authHeaders().set('Idempotency-Key', this.createIdempotencyKey()) }).pipe(map(r => this.unwrap<DisclaimerView>(r)));
  }

  requestTabletSignature(draftId: number) {
    return this.http.post<any>(`${this.base}/customer-onboarding/drafts/${draftId}/tablet-request`, {}, { headers: this.authHeaders().set('Idempotency-Key', this.createIdempotencyKey()) }).pipe(map(r => this.unwrap<DisclaimerView>(r)));
  }

  getTabletDisclaimer(requestId: number) { return this.http.get<any>(`${this.base}/disclaimer-signing-requests/${requestId}/tablet-view`, { headers: this.authHeaders() }).pipe(map(r => this.unwrap<DisclaimerView>(r))); }
  acceptTabletDisclaimer(requestId: number, payload: { signerName: string; signerRelationship: string; confirmedReadAndAccepted: boolean; signatureDataUrl: string }) { return this.http.post<any>(`${this.base}/disclaimer-signing-requests/${requestId}/tablet-acceptance`, payload, { headers: this.authHeaders() }).pipe(map(r => this.unwrap<DisclaimerView>(r))); }
  requestDisclaimerEmail(draftId: number) { return this.http.post<any>(`${this.base}/customer-onboarding/drafts/${draftId}/email-request`, {}, { headers: this.authHeaders().set('Idempotency-Key', this.createIdempotencyKey()) }).pipe(map(r => this.unwrap<DisclaimerView>(r))); }
  getDisclaimerDraft(draftId: number) { return this.http.get<any>(`${this.base}/customer-onboarding/drafts/${draftId}`, { headers: this.authHeaders() }).pipe(map(r => this.unwrap<DisclaimerView>(r))); }
  watchDisclaimerStatus(draftId: number): Observable<DisclaimerView> {
    return new Observable<DisclaimerView>(subscriber => {
      const controller = new AbortController();
      const token = this.auth.getToken();
      fetch(`${this.base}/customer-onboarding/drafts/${draftId}/disclaimer-status`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: controller.signal,
      }).then(async response => {
        if (!response.ok || !response.body) throw new Error('Unable to watch disclaimer status.');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() || '';
          for (const event of events) {
            const data = event.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('');
            if (!data) continue;
            const status = JSON.parse(data) as Partial<DisclaimerView>;
            subscriber.next({ id: draftId, status: status.status || '', acceptanceId: status.acceptanceId });
            if (status.status === 'SIGNED') subscriber.complete();
          }
        }
      }).catch(error => {
        if (error?.name !== 'AbortError') subscriber.error(error);
      });
      return () => controller.abort();
    });
  }
  listDisclaimerAcceptances(customerId: number) { return this.http.get<any>(`${this.base}/customers/${customerId}/disclaimer-acceptances`, { headers: this.authHeaders() }).pipe(map(r => this.unwrap<DisclaimerView[]>(r))); }
  getPublicDisclaimer(token: string) { return this.http.get<any>(`${this.base}/public/disclaimer/${encodeURIComponent(token)}`).pipe(map(r => this.unwrap<DisclaimerView>(r))); }
  acceptPublicDisclaimer(token: string, payload: { signerName: string; signerRelationship: string; confirmedReadAndAccepted: boolean }) {
    return this.http.post<any>(`${this.base}/public/disclaimer/${encodeURIComponent(token)}/accept`, payload).pipe(map(r => this.unwrap<DisclaimerView>(r)));
  }
}
