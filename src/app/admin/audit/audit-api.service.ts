import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { AuthService } from '../../auth.service';

export interface AuditLogRow {
  id: number; branchId?: number; branchCode?: string; actorStaffId?: number; actorUsername?: string;
  actorName?: string; actorRole?: string; actionType: string; resourceType: string; resourceId?: string;
  outcome: string; description: string; httpMethod?: string; requestPath?: string; responseStatus?: number;
  ipAddress?: string; correlationId: string; metadataJson?: string; occurredAt: string;
}
export interface AuditPage { content: AuditLogRow[]; totalElements: number; totalPages: number; number: number; size: number; }

@Injectable({ providedIn: 'root' })
export class AuditApiService {
  private readonly base = '/api/v1/audit-logs';
  constructor(private http: HttpClient, private auth: AuthService) {}
  search(filters: Record<string, unknown>) {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value)); });
    const token = this.auth.getToken(); const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    return this.http.get<any>(this.base, { headers, params }).pipe(timeout(15000), map(response => {
      let value = response; while (value?.data && value.data !== value) value = value.data;
      return value as AuditPage;
    }));
  }
}
