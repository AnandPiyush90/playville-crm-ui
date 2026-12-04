import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, map, Observable, of, tap } from 'rxjs';

export interface LoginPayload {
  username: string;
  password: string;
}

export interface AuthResponse {
  username: string;
  role: string;
  branchId: number;
  branchCode: string;
  branchName?: string;
  token: string;
  expiresInMs: number;
}

export interface ForgotPasswordRequestResponse {
  message?: string;
}

export const AUTH_TOKEN_KEY = 'playville_auth_token';
export const AUTH_USER_KEY = 'playville_auth_user';

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly baseUrl = '/api/v1';

  constructor(private http: HttpClient) {}

  login(payload: LoginPayload): Observable<AuthResponse> {
    return this.http.post<ApiResponse<AuthResponse>>(`${this.baseUrl}/auth/login`, payload).pipe(
      map((response) => {
        if (!response?.success || !response.data?.token) {
          throw new Error(response?.message || 'Invalid username or password.');
        }

        return response.data;
      }),
      tap((response) => {
        if (response?.token) {
          localStorage.setItem(AUTH_TOKEN_KEY, response.token);
          try {
            localStorage.setItem(AUTH_USER_KEY, JSON.stringify(response));
          } catch {}
        }
      })
    );
  }

  requestPasswordReset(email: string): Observable<ForgotPasswordRequestResponse> {
    const normalizedEmail = email.trim();

    return this.http.post<ApiResponse<ForgotPasswordRequestResponse>>(`${this.baseUrl}/auth/forgot-password`, { email: normalizedEmail }).pipe(
      map((response) => {
        if (!response?.success) {
          throw new Error(response?.message || 'Unable to send the password reset email right now.');
        }

        return response.data ?? { message: response.message ?? 'Password reset instructions sent.' };
      })
    );
  }

  resetPassword(token: string, newPassword: string): Observable<{ message?: string }> {
    return this.http.post<ApiResponse<{ message?: string }>>(`${this.baseUrl}/auth/reset-password`, { token, newPassword }).pipe(
      map((response) => {
        if (!response?.success) {
          throw new Error(response?.message || 'Unable to reset your password right now.');
        }

        return response.data ?? { message: response.message ?? 'Password updated successfully.' };
      })
    );
  }

  getToken(): string | null {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  }

  logout(): void {
    const token = this.getToken();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();

    this.http.post(`${this.baseUrl}/auth/logout`, {}, { headers }).pipe(
      catchError(() => of(null))
    ).subscribe();

    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  }

  isAuthenticated(): boolean {
    const token = this.getToken();

    if (!token) {
      return false;
    }

    const parts = token.split('.');
    if (parts.length !== 3) {
      return true;
    }

    try {
      const payload = JSON.parse(this.decodeBase64Url(parts[1])) as { exp?: unknown };
      if (typeof payload.exp !== 'number') {
        return true;
      }

      if (payload.exp * 1000 <= Date.now()) {
        this.clearSession();
        return false;
      }

      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  clearSession(): void {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  }

  getUser(): AuthResponse | null {
    try {
      const raw = localStorage.getItem(AUTH_USER_KEY);
      return raw ? (JSON.parse(raw) as AuthResponse) : null;
    } catch {
      return null;
    }
  }

  getBranchId(): number | null {
    const u = this.getUser();
    return u?.branchId ?? null;
  }

  private decodeBase64Url(value: string): string {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    return decodeURIComponent(
      Array.from(atob(padded), (character) => `%${character.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')
    );
  }
}
