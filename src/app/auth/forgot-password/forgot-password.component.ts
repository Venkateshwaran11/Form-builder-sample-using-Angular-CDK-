import { Component } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { LoginService } from '../login/services/login.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule, RouterModule],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.css'
})
export class ForgotPasswordComponent {
  form: FormGroup;
  isLoading = false;
  submitted = false;
  errorMessage = '';

  constructor(private fb: FormBuilder, private loginService: LoginService) {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]]
    });
  }

  submit(): void {
    this.errorMessage = '';
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    const email = String(this.form.value.email).trim();
    this.loginService.forgotPassword(email).pipe(finalize(() => this.isLoading = false)).subscribe({
      next: () => this.submitted = true,
      error: (err: any) => {
        this.errorMessage = err.error?.message || 'Unable to process your request. Please try again.';
      }
    });
  }
}
