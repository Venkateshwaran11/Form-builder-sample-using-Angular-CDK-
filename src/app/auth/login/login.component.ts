import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { LoginService } from './services/login.service';
import { AuthService } from '../../core/analytics/services/auth.service';
import { AlertDialogComponent } from '../../shared/dialogs/alert-dialog/alert-dialog.component';
import { MatDialog } from '@angular/material/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { exhaustMap, Subject, takeUntil, tap, finalize, catchError, EMPTY } from 'rxjs';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ FormsModule, MatIconModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit, OnDestroy {
  @Output() onLogin = new EventEmitter<void>();
  userObject = {
    email: '',
    password: ''
  };
  showPassword = false;
  isLoading = false;
  loginClick$ = new Subject<void>();
  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private loginService: LoginService,
    private authService: AuthService,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.loginClick$
      .pipe(
        tap(() => (this.isLoading = true)),
        exhaustMap(() =>
          this.loginService.loginUser(this.userObject).pipe(
            catchError(err => {
              this.dialog.open(AlertDialogComponent, {
                data: {
                  title: 'Error',
                  message: this.getLoginErrorMessage(err),
                  type: 'error'
                },
                width: '420px',
                disableClose: false,
                panelClass: 'mat-dialog-clean'
              });
              return EMPTY;
            }),
            finalize(() => (this.isLoading = false))
          )
        ),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (res: any) => {
          if (!res) return;
          localStorage.setItem('token', res.token);
          localStorage.setItem('user', JSON.stringify(res.user));

          this.authService.setUser(res.user);

          this.router.navigate(['/dashboard']);
        }
      });
  }

  getLoginErrorMessage(error: unknown): string {
    const httpError = error as HttpErrorResponse;

    if (httpError?.status === 429) {
      const retryAfter = httpError.headers?.get('Retry-After');
      const retrySeconds = Number(retryAfter);

      if (retryAfter && Number.isFinite(retrySeconds) && retrySeconds > 0) {
        const retryText = retrySeconds >= 60
          ? `${Math.ceil(retrySeconds / 60)} minute${Math.ceil(retrySeconds / 60) === 1 ? '' : 's'}`
          : `${retrySeconds} second${retrySeconds === 1 ? '' : 's'}`;

        return `Too many login attempts. Please try again in ${retryText}.`;
      }

      return 'Too many login attempts. Please wait and try again later.';
    }

    return httpError?.error?.message || 'Login failed. Please check your credentials.';
  }

  login(): void {
    this.loginClick$.next();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
