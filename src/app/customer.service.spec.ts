import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { CustomerOnboardingRequest, CustomerService } from './customer.service';

describe('CustomerService', () => {
  it('sends an idempotency key when onboarding a customer', async () => {
    let requestUrl = '';
    let requestOptions: any;
    const http = {
      post: (url: string, _payload: unknown, options: any) => {
        requestUrl = url;
        requestOptions = options;
        return of({ data: { customer: { id: 1, phoneNumber: '9999999999', parentName: 'Asha' }, kids: [] } });
      },
    };
    const auth = { getToken: () => 'token-123' };
    const service = new CustomerService(http as any, auth as any);
    const payload: CustomerOnboardingRequest = {
      customer: { phoneNumber: '9999999999', parentName: 'Asha', disclaimerAccepted: true },
      kids: [{ kidName: 'Ria', dob: '2020-01-01', gender: 'Female' }],
      visitPurpose: 'COMPLIMENTARY_TRIAL',
    };

    await firstValueFrom(service.onboardCustomer(payload, 'trial-key-1'));

    expect(requestUrl).toBe('/api/v1/customer-onboarding');
    expect(requestOptions.headers.get('Authorization')).toBe('Bearer token-123');
    expect(requestOptions.headers.get('Idempotency-Key')).toBe('trial-key-1');
  });
});
