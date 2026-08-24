import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../../auth.service';
import { EmailSettingsApiService } from './email-settings-api.service';

describe('EmailSettingsApiService', () => {
  let service: EmailSettingsApiService; let http: HttpTestingController;
  beforeEach(() => { TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), EmailSettingsApiService, { provide: AuthService, useValue: { getToken: () => 'test-token' } }] }); service = TestBed.inject(EmailSettingsApiService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  it('returns null when the branch has no saved provider', () => { let result: unknown = 'unset'; service.getConfig().subscribe(value => result = value); const request = http.expectOne('/api/v1/branches/current/email-provider'); expect(request.request.headers.get('Authorization')).toBe('Bearer test-token'); request.flush({ success: true, data: null }); expect(result).toBeNull(); });
  it('sends a test recipient to the provider test endpoint', () => { service.testConfig('owner@example.com').subscribe(); const request = http.expectOne('/api/v1/branches/current/email-provider/test'); expect(request.request.body).toEqual({ destination: 'owner@example.com' }); request.flush({ success: true, data: { id: 1 } }); });
  it('queues a failed delivery for retry', () => { service.retry(42).subscribe(); const request = http.expectOne('/api/v1/notification-deliveries/42/retry'); expect(request.request.method).toBe('POST'); request.flush({ success: true, data: { id: 42 } }); });
});
