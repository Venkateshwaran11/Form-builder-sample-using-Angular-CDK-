import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SnackbarService } from '../shared/services/snackbar.service';
import { AuthService } from '../core/analytics/services/auth.service';
import { SessionExpiredDialogComponent } from '../shared/dialogs/session-expired-dialog/session-expired-dialog.component';

let isSessionExpiredDialogOpen = false;

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackbar = inject(SnackbarService);
  const auth = inject(AuthService);
  const dialog = inject(MatDialog);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      switch (error.status) {
        case 401:
          snackbar.error('Unauthorized: Please login again.');
          break;
        case 403:
          if (req.url.includes('/auth/login') || req.url.includes('/auth/register')) {
            snackbar.error(error.error?.message || 'Access denied.');
            break;
          }

          if (!isSessionExpiredDialogOpen) {
            isSessionExpiredDialogOpen = true;
            const dialogRef = dialog.open(SessionExpiredDialogComponent, {
              width: '440px',
              disableClose: true,
              panelClass: 'mat-dialog-clean',
              backdropClass: 'cdk-overlay-dark-backdrop'
            });

            dialogRef.afterClosed().subscribe(() => {
              isSessionExpiredDialogOpen = false;
            });
          }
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
