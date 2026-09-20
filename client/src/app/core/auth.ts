import { inject } from '@angular/core';
import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

export interface SessionUser { avatarId?:string|null; pendingUsername?:string|null; age?: number | null; id: number; username: string; displayName: string; email: string; role: 'user' | 'group-admin' | 'super-admin'; }
/** Attach credentials only to our API; clear expired sessions. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);
  const token = localStorage.getItem('sessionToken');
  const isApi = request.url.startsWith('http://localhost:3000/api/');
  return next(isApi && token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request).pipe(
    catchError(error => {
      if (isApi && error.status === 401 && !request.url.endsWith('/login')) {
        localStorage.removeItem('currentUser'); localStorage.removeItem('sessionToken');
        void router.navigate(['/login']);
      }
      throw error;
    })
  );
};
/** Validate each protected navigation against the server's current role. */
export const authGuard: CanActivateFn = route => {
  const http = inject(HttpClient); const router = inject(Router);
  if (!localStorage.getItem('sessionToken')) return router.createUrlTree(['/login']);
  return http.get<SessionUser>('http://localhost:3000/api/me').pipe(
    map(user => {
      localStorage.setItem('currentUser', JSON.stringify(user));
      return route.data['superAdmin'] && user.role !== 'super-admin' ? router.createUrlTree(['/dashboard']) : true;
    }),
    catchError(() => of(router.createUrlTree(['/login'])))
  );
};
