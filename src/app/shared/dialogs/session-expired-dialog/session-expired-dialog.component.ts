import { Component, OnInit, inject, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../../../core/analytics/services/auth.service';
import { LoginService } from '../../../auth/login/services/login.service';
import { SnackbarService } from '../../services/snackbar.service';

@Component({
  selector: 'app-session-expired-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, MatIconModule, MatButtonModule],
  templateUrl: './session-expired-dialog.component.html',
  styleUrl: './session-expired-dialog.component.css'
})
export class SessionExpiredDialogComponent implements OnInit {
  dialogRef = inject(MatDialogRef<SessionExpiredDialogComponent>);
  private authService = inject(AuthService);
  private loginService = inject(LoginService);
  private snackbar = inject(SnackbarService);

  @ViewChild('passwordInput') passwordInput?: ElementRef<HTMLInputElement>;

  step: 'prompt' | 'password' = 'prompt';
  email = '';
  username = '';
  profileImage = '';
  password = '';
  showPassword = false;
  isLoading = false;
  errorMessage = '';
  hasPresetEmail = false;

  ngOnInit(): void {
    const user = this.authService.currentUser() || this.getCachedUser();
    if (user) {
      this.email = user.email || '';
      this.username = user.username || '';
      this.profileImage = user.profileImage || '';
      this.hasPresetEmail = !!this.email;
    }
  }

  private getCachedUser(): any {
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }

  startRelogin(): void {
    // Clear old expired session token
    localStorage.removeItem('token');
    this.errorMessage = '';
    this.password = '';
    this.step = 'password';
    setTimeout(() => {
      this.passwordInput?.nativeElement?.focus();
    }, 150);
  }

  relogin(): void {
    if (!this.email.trim()) {
      this.errorMessage = 'Email address is required.';
      return;
    }

    if (!this.password) {
      this.errorMessage = 'Please enter your password to continue.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.loginService.loginUser({
      email: this.email.trim(),
      password: this.password
    }).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res && res.token) {
          localStorage.setItem('token', res.token);
          if (res.user) {
            localStorage.setItem('user', JSON.stringify(res.user));
            this.authService.setUser(res.user);
          }
          this.snackbar.success('Session restored successfully. Welcome back!');
          this.dialogRef.close(true);
        } else {
          this.errorMessage = 'Login succeeded but no token was received.';
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        this.errorMessage = err.error?.message || 'Invalid password or login failed. Please try again.';
      }
    });
  }

  exitApp(): void {
    this.dialogRef.close(false);
    this.authService.logout();
    this.snackbar.info('Logged out from application.');
  }
}
