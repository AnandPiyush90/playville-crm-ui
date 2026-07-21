import { describe, it, expect } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  it('adds and removes toast messages', () => {
    const service = new ToastService();
    let messages: any[] = [];
    const subscription = service.messages$.subscribe((value) => (messages = value));
    service.success('Saved', 1000);
    expect(messages.length).toBe(1);
    service.dismiss(messages[0].id);
    expect(messages.length).toBe(0);
    subscription.unsubscribe();
  });
});
