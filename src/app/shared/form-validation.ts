import { AbstractControl, ValidatorFn, Validators } from '@angular/forms';

export const PHONE_PATTERN = /^\+?[1-9]\d{7,14}$/;

export const optionalPhoneValidator: ValidatorFn = Validators.pattern(PHONE_PATTERN);

export const optionalEmailValidator: ValidatorFn = (control: AbstractControl) => {
  const value = (control.value ?? '').toString().trim();
  if (!value) return null;
  return Validators.email(control);
};

export function apiErrorMessage(error: any, fallback: string): string {
  const body = error?.error ?? error;
  const messages = [
    ...messagesFromObject(body?.fieldErrors),
    ...messagesFromObject(body?.errors),
    ...messagesFromObject(body?.violations),
    ...messagesFromObject(body?.data?.fieldErrors),
    ...messagesFromObject(body?.data?.errors),
    ...messagesFromObject(body?.data),
  ];

  return messages.length ? messages.join(' ') : body?.message || error?.message || fallback;
}

export function controlError(control: AbstractControl | null | undefined, label: string): string {
  if (!control || !(control.touched || control.dirty) || !control.errors) return '';
  if (control.errors['required']) return `${label} is required.`;
  if (control.errors['email']) return `Enter a valid email address.`;
  if (control.errors['pattern']) return `${label} must include country code when needed, for example +14155552671 or 9876543210.`;
  if (control.errors['min']) return `${label} must be ${control.errors['min'].min} or more.`;
  if (control.errors['minlength']) return `${label} must be at least ${control.errors['minlength'].requiredLength} characters.`;
  return `${label} is invalid.`;
}

function messagesFromObject(value: any): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.flatMap((entry) => messagesFromObject(entry));
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object') return [];
  if (typeof value.message === 'string') {
    const field = value.field || value.fieldName || value.property || value.path;
    return [field ? `${field}: ${value.message}` : value.message];
  }
  return Object.entries(value).flatMap(([field, message]) => {
    if (typeof message === 'string') return [`${field}: ${message}`];
    if (Array.isArray(message)) return message.map((entry) => `${field}: ${entry}`);
    return messagesFromObject(message).map((entry) => `${field}: ${entry}`);
  });
}
