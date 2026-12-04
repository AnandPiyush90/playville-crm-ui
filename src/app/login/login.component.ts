import { ChangeDetectorRef, Component } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../auth.service';
import { ToastService } from '../toast/toast.service';
import { NativeToggleDirective } from '../shared/native-toggle.directive';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, NativeToggleDirective],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent {
  form: FormGroup;

  loading = false;
  error = '';
  forgotPasswordMode = false;
  forgotPasswordLoading = false;
  forgotPasswordError = '';
  forgotPasswordSuccess = false;

  constructor(private fb: FormBuilder, private auth: AuthService, private router: Router, private toast: ToastService, private cdr: ChangeDetectorRef) {
    this.form = this.fb.group({
      username: ['', [Validators.required]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      rememberMe: [false],
      forgotPasswordEmail: ['', [Validators.email]],
    });
  }

  toggleForgotPassword(): void {
    this.forgotPasswordMode = !this.forgotPasswordMode;
    this.forgotPasswordError = '';
    this.forgotPasswordSuccess = false;

    if (!this.forgotPasswordMode) {
      this.form.patchValue({ forgotPasswordEmail: '' });
    }

    this.form.get('forgotPasswordEmail')?.markAsUntouched();
    this.cdr.detectChanges();
  }

  submitForgotPassword(): void {
    const emailControl = this.form.get('forgotPasswordEmail');
    const email = (emailControl?.value ?? '').trim();

    if (!email || emailControl?.invalid) {
      emailControl?.markAsTouched();
      this.forgotPasswordError = 'Please enter a valid registered email address.';
      this.forgotPasswordSuccess = false;
      this.cdr.detectChanges();
      return;
    }

    this.forgotPasswordLoading = true;
    this.forgotPasswordError = '';
    this.forgotPasswordSuccess = false;
    this.cdr.detectChanges();

    this.auth.requestPasswordReset(email).subscribe({
      next: () => {
        this.forgotPasswordLoading = false;
        this.forgotPasswordSuccess = true;
        this.forgotPasswordError = '';
        this.form.patchValue({ forgotPasswordEmail: '' });
        this.toast.success('Password reset instructions have been sent to your email.');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.forgotPasswordLoading = false;
        this.forgotPasswordSuccess = false;
        this.forgotPasswordError = this.getForgotPasswordErrorMessage(err);
        this.toast.error(this.forgotPasswordError);
        this.cdr.detectChanges();
      },
    });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();

    const values = this.form.getRawValue() as { username: string; password: string; rememberMe: boolean };
    this.auth.login({ username: values.username, password: values.password }).subscribe({
      next: () => {
        this.loading = false;
        this.cdr.detectChanges();
        this.router.navigate(['/admin']);
      },
      error: (err) => {
        this.loading = false;
        this.error = this.getLoginErrorMessage(err);
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }

  private getLoginErrorMessage(err: any): string {
    const backendMessage = typeof err?.error === 'string' ? err.error : err?.error?.message;

    if (err?.status === 401 || err?.status === 403) {
      return backendMessage || 'Invalid username or password.';
    }

    return backendMessage || err?.message || 'Login failed. Please check your credentials and try again.';
  }

  private getForgotPasswordErrorMessage(err: any): string {
    const backendMessage = typeof err?.error === 'string' ? err.error : err?.error?.message;
    return backendMessage || err?.message || 'We could not send the password reset email. Please try again.';
  }
}
