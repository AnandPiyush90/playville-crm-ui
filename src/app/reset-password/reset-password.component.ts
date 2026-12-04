import { CommonModule } from '@angular/common';
import { Component, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../auth.service';
import { ToastService } from '../toast/toast.service';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  template: `
    <section class="reset-shell">
      <div class="reset-card">
        <header class="reset-header">
          <h1>Reset your password</h1>
          <p>Choose a new password for your Playville CRM account.</p>
        </header>

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <label class="field-group">
            <span>New password</span>
            <input type="password" formControlName="newPassword" placeholder="Enter a new password" autocomplete="new-password" />
          </label>
          <div class="field-error" *ngIf="form.controls['newPassword'].invalid && form.controls['newPassword'].touched">
            <span *ngIf="form.controls['newPassword'].errors?.['required']">New password is required.</span>
            <span *ngIf="form.controls['newPassword'].errors?.['minlength']">Password must be at least 8 characters.</span>
          </div>

          <label class="field-group">
            <span>Confirm password</span>
            <input type="password" formControlName="confirmPassword" placeholder="Confirm your password" autocomplete="new-password" />
          </label>
          <div class="field-error" *ngIf="form.controls['confirmPassword'].invalid && form.controls['confirmPassword'].touched">
            <span *ngIf="form.controls['confirmPassword'].errors?.['required']">Please confirm your password.</span>
          </div>
          <div class="field-error" *ngIf="form.errors?.['passwordMismatch'] && form.controls['confirmPassword'].touched">
            <span>Passwords do not match.</span>
          </div>

          <button type="submit" [disabled]="loading || form.invalid">
            {{ loading ? 'Updating password...' : 'Update password' }}
          </button>
        </form>

        <div class="form-message error" *ngIf="error" role="alert" aria-live="assertive">
          {{ error }}
        </div>
        <div class="form-message success" *ngIf="success" role="status" aria-live="polite">
          {{ success }}
        </div>
      </div>
    </section>
  `,
  styles: [
    `:host { display:block; min-height:100vh; background: radial-gradient(circle at 20% 12%, var(--wash-blue), transparent 26rem), radial-gradient(circle at 78% 16%, var(--wash-yellow), transparent 24rem), linear-gradient(180deg, var(--app-bg), var(--surface-soft)); }
    .reset-shell { display:flex; align-items:center; justify-content:center; min-height:100vh; padding:1.5rem; }
    .reset-card { width:min(460px,100%); background:var(--surface); border:1px solid var(--border); border-radius:1.25rem; box-shadow:var(--shadow-card); padding:2rem; }
    .reset-header { margin-bottom:1.5rem; }
    .reset-header h1 { margin:0 0 .5rem; color:var(--text-strong); font-size:1.8rem; }
    .reset-header p { margin:0; color:var(--text-muted); }
    .field-group { display:grid; gap:.5rem; margin-bottom:1rem; color:var(--text); }
    .field-group span { font-weight:700; }
    .field-group input { width:100%; min-height:3rem; padding:.9rem 1rem; font-size:1rem; }
    button { width:100%; min-height:3.25rem; border:none; border-radius:.9rem; background:linear-gradient(135deg, var(--brand-blue), var(--brand-purple)); color:white; font-weight:800; cursor:pointer; }
    button:disabled { opacity:.55; cursor:not-allowed; }
    .field-error { color:var(--danger); margin:-0.35rem 0 0.9rem; font-size:.85rem; }
    .form-message { margin-top:1rem; padding:.9rem 1rem; border-radius:var(--radius-control); font-weight:700; text-align:center; }
    .form-message.error { border:1px solid rgba(212, 38, 71, 0.35); background:rgba(212, 38, 71, 0.12); color:var(--danger); }
    .form-message.success { border:1px solid rgba(38, 166, 91, 0.35); background:rgba(38, 166, 91, 0.1); color:var(--success); }
    `],
})
export class ResetPasswordComponent {
  form: FormGroup;
  loading = false;
  error = '';
  success = '';

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private auth: AuthService,
    private router: Router,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
  ) {
    this.form = this.fb.group({
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    }, { validators: this.passwordMatchValidator });
  }

  passwordMatchValidator(group: FormGroup) {
    const password = group.get('newPassword')?.value;
    const confirm = group.get('confirmPassword')?.value;
    return password === confirm ? null : { passwordMismatch: true };
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.error = 'Reset token is missing. Please request a new password reset link.';
      this.toast.error(this.error);
      this.cdr.detectChanges();
      return;
    }

    this.loading = true;
    this.error = '';
    this.success = '';
    this.cdr.detectChanges();

    this.auth.resetPassword(token, this.form.get('newPassword')?.value).subscribe({
      next: (response) => {
        this.loading = false;
        this.success = response.message || 'Password updated successfully.';
        this.toast.success(this.success);
        this.cdr.detectChanges();

        setTimeout(() => this.router.navigate(['/login']), 1500);
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.message || 'Unable to reset your password right now.';
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }
}
