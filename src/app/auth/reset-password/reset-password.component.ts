import { Component, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { LoginService } from '../login/services/login.service';

function passwordMatch(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  return password && confirmPassword && password !== confirmPassword ? { passwordMismatch: true } : null;
}

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule, RouterModule],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.css'
})
export class ResetPasswordComponent implements OnInit {
  form: FormGroup;
  token = '';
  isLoading = false;
  success = false;
  errorMessage = '';
  isPreviousPasswordError = false;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private loginService: LoginService
  ) {
    this.form = this.fb.group({
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', Validators.required]
    }, { validators: passwordMatch });
  }

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') || '';
    if (!this.token) this.errorMessage = 'Reset link is invalid or incomplete.';
  }

  submit(): void {
    this.errorMessage = '';
    this.isPreviousPasswordError = false;
    if (!this.token) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.loginService.resetPassword(this.token, this.form.value.password, this.form.value.confirmPassword)
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: () => this.success = true,
        error: (err: HttpErrorResponse) => {
          const message = typeof err.error?.message === 'string'
            ? err.error.message
            : 'This reset link is invalid or expired.';

          this.isPreviousPasswordError =
            message === 'New password must be different from your previous password';
          this.errorMessage = message;
        }
      });
  }

  goToLogin(): void {
    this.router.navigate(['/']);
  }
}
