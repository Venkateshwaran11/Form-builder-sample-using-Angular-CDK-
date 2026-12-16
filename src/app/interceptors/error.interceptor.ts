import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import {
  catchError,
  finalize,
  map,
  Observable,
  shareReplay,
  switchMap,
  take,
  throwError
} from 'rxjs';
import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SnackbarService } from '../shared/services/snackbar.service';
import { AuthService } from '../core/analytics/services/auth.service';
import { SessionExpiredDialogComponent } from '../shared/dialogs/session-expired-dialog/session-expired-dialog.component';

let sessionRecovery$: Observable<boolean> | null = null;

function getSessionRecovery(dialog: MatDialog): Observable<boolean> {
  if (sessionRecovery$) {
    return sessionRecovery$;
  }

  const dialogRef = dialog.open(SessionExpiredDialogComponent, {
    width: '440px',
    disableClose: true,
    panelClass: 'mat-dialog-clean',
    backdropClass: 'cdk-overlay-dark-backdrop'
  });

  const recovery$ = dialogRef.afterClosed().pipe(
    take(1),
    map(result => result === true),
    finalize(() => {
      sessionRecovery$ = null;
    }),
    shareReplay({ bufferSize: 1, refCount: false })
  );
  sessionRecovery$ = recovery$;
  return recovery$;
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackbar = inject(SnackbarService);
  const auth = inject(AuthService);
  const dialog = inject(MatDialog);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const isAuthRequest = req.url.includes('/auth/login') || req.url.includes('/auth/register');

      if (error.status === 401 && !isAuthRequest) {
        return getSessionRecovery(dialog).pipe(
          switchMap(sessionRestored => {
            const token = auth.getAuthToken();
            if (!sessionRestored || !token) {
              return throwError(() => error);
            }

            return next(req.clone({
              setHeaders: { Authorization: `Bearer ${token}` }
            }));
          })
        );
      }

      switch (error.status) {
        case 401:
          snackbar.error(error.error?.message || 'Unable to authenticate. Please check your credentials.');
          break;
        case 403:
          snackbar.error(error.error?.message || 'You do not have permission to perform this action.');
          break;
        case 404:
          snackbar.error('Resource not found.');
          break;
        case 500:
          snackbar.error('Server Error: Backend is down.');
          break;
        default:
          snackbar.error(error.error?.message || 'An error occurred. Please try again.');
          break;
      }
      return throwError(() => error);
    })
  );
};
