import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { AuthService } from '../../auth.service';

export type EmailProviderType = 'GMAIL_SMTP' | 'CUSTOM_SMTP';
export type EmailTlsMode = 'STARTTLS' | 'SSL_TLS';

export interface EmailProviderConfig {
  id: number;
  providerType: EmailProviderType;
  host: string;
  port: number;
  username: string;
  tlsMode: EmailTlsMode;
  fromEmail: string;
  fromName: string;
  replyToEmail?: string;
  enabled: boolean;
  passwordConfigured: boolean;
  lastTestStatus?: string;
  lastTestedAt?: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
}

export interface EmailProviderConfigRequest {
  providerType: EmailProviderType;
  host?: string;
  port: number;
  username: string;
  password?: string;
  tlsMode: EmailTlsMode;
  fromEmail: string;
  fromName: string;
  replyToEmail?: string;
  enabled: boolean;
}

export interface NotificationDelivery {
  id: number;
  purpose: string;
  channel: string;
  destination: string;
  status: string;
  referenceType?: string;
  referenceId?: number;
  errorCode?: string;
  attemptCount: number;
  createdAt: string;
  sentAt?: string;
  nextRetryAt?: string;
  lastAttemptAt?: string;
}

interface ApiResponse<T> { success: boolean; message?: string; data: T; }

@Injectable({ providedIn: 'root' })
export class EmailSettingsApiService {
  private readonly baseUrl = '/api/v1';
  constructor(private http: HttpClient, private auth: AuthService) {}

  getConfig(): Observable<EmailProviderConfig | null> {
    return this.http.get<ApiResponse<EmailProviderConfig | null>>(`${this.baseUrl}/branches/current/email-provider`, { headers: this.headers() }).pipe(map(response => this.unwrap(response)));
  }

  saveConfig(request: EmailProviderConfigRequest): Observable<EmailProviderConfig> {
    return this.http.put<ApiResponse<EmailProviderConfig>>(`${this.baseUrl}/branches/current/email-provider`, request, { headers: this.headers() }).pipe(map(response => this.unwrap(response)));
  }

  testConfig(recipient: string): Observable<EmailProviderConfig> {
    return this.http.post<ApiResponse<EmailProviderConfig>>(`${this.baseUrl}/branches/current/email-provider/test`, { destination: recipient }, { headers: this.headers() }).pipe(map(response => this.unwrap(response)));
  }

  deliveries(page = 0, size = 100): Observable<NotificationDelivery[]> {
    return this.http.get<ApiResponse<NotificationDelivery[]>>(`${this.baseUrl}/notification-deliveries?page=${page}&size=${size}`, { headers: this.headers() }).pipe(map(response => this.unwrap(response)));
  }

  retry(id: number): Observable<NotificationDelivery> {
    return this.http.post<ApiResponse<NotificationDelivery>>(`${this.baseUrl}/notification-deliveries/${id}/retry`, {}, { headers: this.headers() }).pipe(map(response => this.unwrap(response)));
  }

  private headers() { const token = this.auth.getToken(); return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders(); }
  private unwrap<T>(response: ApiResponse<T>): T { if (!response?.success) throw new Error(response?.message || 'Request failed.'); return response.data; }
}
