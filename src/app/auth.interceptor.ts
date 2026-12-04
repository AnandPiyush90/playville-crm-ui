import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);

  return next(request).pipe(
    catchError((error) => {
      const isAuthRequest = request.url.includes('/auth/');

      if (error?.status === 401 && !isAuthRequest) {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(AUTH_USER_KEY);
        void router.navigateByUrl('/login');
      }

      return throwError(() => error);
    })
  );
};