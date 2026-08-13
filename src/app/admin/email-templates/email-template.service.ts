import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { AuthService } from '../../auth.service';

export interface EmailTemplateVariable { key: string; label: string; example: string; }
export interface EmailTemplate {
  key: string;
  name: string;
  description: string;
  subject: string;
  bodyText: string;
  variables: EmailTemplateVariable[];
  customized: boolean;
  version?: number;
  updatedAt?: string;
}
export interface RenderedEmailTemplate { subject: string; bodyText: string; }

@Injectable({ providedIn: 'root' })
export class EmailTemplateApiService {
  private readonly base = '/api/v1/system-settings/email-templates';
  constructor(private http: HttpClient, private auth: AuthService) {}
  private headers() { const token = this.auth.getToken(); return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders(); }
  private unwrap<T>(response: any): T { return response?.data ?? response as T; }
  list() { return this.http.get<any>(this.base, { headers: this.headers() }).pipe(timeout(10000), map(r => this.unwrap<EmailTemplate[]>(r))); }
  save(key: string, payload: { subject: string; bodyText: string; version?: number }) { return this.http.put<any>(`${this.base}/${encodeURIComponent(key)}`, payload, { headers: this.headers() }).pipe(timeout(10000), map(r => this.unwrap<EmailTemplate>(r))); }
  preview(key: string, variables: Record<string, string> = {}) { return this.http.post<any>(`${this.base}/${encodeURIComponent(key)}/preview`, { variables }, { headers: this.headers() }).pipe(timeout(10000), map(r => this.unwrap<RenderedEmailTemplate>(r))); }
  reset(key: string) { return this.http.delete<any>(`${this.base}/${encodeURIComponent(key)}`, { headers: this.headers() }).pipe(timeout(10000), map(r => this.unwrap<EmailTemplate>(r))); }
}
