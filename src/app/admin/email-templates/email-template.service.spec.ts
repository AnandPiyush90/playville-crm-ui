import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { AuthService } from '../../auth.service';
import { EmailTemplateApiService } from './email-template.service';

describe('EmailTemplateApiService', () => {
  let service: EmailTemplateApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), EmailTemplateApiService, { provide: AuthService, useValue: { getToken: () => 'test-token' } }] });
    service = TestBed.inject(EmailTemplateApiService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads and unwraps branch templates with authentication', () => {
    let result: any[] = [];
    service.list().subscribe(rows => result = rows);
    const request = http.expectOne('/api/v1/system-settings/email-templates');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush({ success: true, data: [{ key: 'INVOICE', name: 'Invoice Email', variables: [] }] });
    expect(result[0].key).toBe('INVOICE');
  });
});
