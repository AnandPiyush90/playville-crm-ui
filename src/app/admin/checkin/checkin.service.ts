import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../auth.service';
import { Observable } from 'rxjs';
import { map, timeout } from 'rxjs/operators';

export interface CheckinRequest {
  customerId: number;
  kidIds: number[];
  visitType?: 'PAID_PACKAGE' | 'COMPLIMENTARY_TRIAL' | 'PROMOTIONAL' | 'MANUAL_COMP' | 'WALK_IN';
  entitlementId?: number;
  notes?: string;
}

export interface CheckoutRequest {
  extraCharges?: number;
  checkoutNotes?: string;
  conversionOutcome?: 'PURCHASED' | 'FOLLOW_UP_REQUIRED' | 'DECLINED' | 'NOT_OFFERED';
  conversionReason?: 'PRICE' | 'NEEDS_TIME' | 'CHILD_NOT_INTERESTED' | 'WILL_RETURN' | 'OTHER';
  purchaseId?: number;
  followUpAt?: string;
}

export interface SessionItem {
  id: number;
  skuId: number;
  productName: string;
  skuCode: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxableAmount: number;
  taxAmount: number;
  lineTotal: number;
  status: 'OPEN' | 'CHARGED' | 'CANCELLED';
  addedByStaffName?: string;
  notes?: string;
  addedAt?: string;
}

export interface CheckoutPreview {
  checkinId: number;
  visitType?: string;
  sessionsToConsume?: number;
  extraCharges?: number;
  sessionItems?: SessionItem[];
  itemsTaxableAmount?: number;
  itemsTaxAmount?: number;
  itemsTotal?: number;
  trialConversionEligible?: boolean;
  customerHasActivePaidEntitlement?: boolean;
}

export interface CheckinResponse {
  id?: number;
  checkinId?: number;
  customerId: number;
  parentName?: string;
  phoneNumber?: string;
  branchId?: number;
  branchCode?: string;
  kidId?: number;
  kids?: Array<{ id: number; kidName: string; dob?: string; gender?: string }>;
  checkedInAt?: string;
  checkedOutAt?: string;
  checkinTime?: string;
  checkoutTime?: string;
  status?: string;
  kidsCount?: number;
  sessionBalance?: number;
  sessionsDeducted?: number;
  balanceBefore?: number;
  balanceAfter?: number;
  extraCharges?: number;
  gstAmount?: number;
  totalCharged?: number;
  checkoutNotes?: string;
  visitType?: string;
  entitlementAllocations?: Array<{
    kidId?: number;
    entitlementId?: number;
    entitlementType?: string;
    sessionsReserved?: number;
  }>;
  conversionStatus?: string;
  sessionItems?: SessionItem[];
  sessionItemsTotal?: number;
}

@Injectable({ providedIn: 'root' })
export class CheckinService {
  private readonly base = '/api/v1';

  constructor(private http: HttpClient, private auth: AuthService) {}

  private authHeaders() {
    const token = this.auth.getToken();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  checkIn(payload: CheckinRequest): Observable<CheckinResponse> {
    return this.http.post<any>(`${this.base}/checkins`, payload, { headers: this.authHeaders() }).pipe(
      timeout(10000),
      map((r) => r?.data ?? r)
    );
  }

  getActiveCheckins(): Observable<CheckinResponse[]> {
    return this.http.get<any>(`${this.base}/checkins/active`, { headers: this.authHeaders() }).pipe(
      timeout(8000),
      map((r) => r?.data ?? r ?? [])
    );
  }

  checkOut(checkinId: number, payload: CheckoutRequest = {}): Observable<CheckinResponse> {
    return this.http.post<any>(`${this.base}/checkins/${checkinId}/checkout`, payload, { headers: this.authHeaders() }).pipe(
      timeout(10000),
      map((r) => r?.data ?? r)
    );
  }

  getCheckoutPreview(checkinId: number): Observable<CheckoutPreview> {
    return this.http.get<any>(`${this.base}/checkins/${checkinId}/checkout-preview`, { headers: this.authHeaders() }).pipe(
      timeout(8000),
      map((r) => r?.data ?? r)
    );
  }

  cancelCheckin(checkinId: number, reason: string): Observable<CheckinResponse> {
    return this.http.post<any>(`${this.base}/checkins/${checkinId}/cancel`, { reason }, { headers: this.authHeaders() }).pipe(
      timeout(10000),
      map((r) => r?.data ?? r)
    );
  }

  getSessionItems(checkinId: number): Observable<SessionItem[]> {
    return this.http.get<any>(`${this.base}/checkins/${checkinId}/items`, { headers: this.authHeaders() }).pipe(
      timeout(8000), map((r) => r?.data ?? r ?? [])
    );
  }

  addSessionItem(checkinId: number, skuId: number, quantity: number, notes?: string): Observable<SessionItem[]> {
    return this.http.post<any>(`${this.base}/checkins/${checkinId}/items`, { skuId, quantity, notes }, { headers: this.authHeaders() }).pipe(
      timeout(10000), map((r) => r?.data ?? r ?? [])
    );
  }

  updateSessionItem(checkinId: number, item: SessionItem, quantity: number): Observable<SessionItem[]> {
    return this.http.put<any>(`${this.base}/checkins/${checkinId}/items/${item.id}`, { skuId: item.skuId, quantity, notes: item.notes }, { headers: this.authHeaders() }).pipe(
      timeout(10000), map((r) => r?.data ?? r ?? [])
    );
  }

  removeSessionItem(checkinId: number, itemId: number): Observable<SessionItem[]> {
    return this.http.delete<any>(`${this.base}/checkins/${checkinId}/items/${itemId}`, { headers: this.authHeaders() }).pipe(
      timeout(10000), map((r) => r?.data ?? r ?? [])
    );
  }
}
