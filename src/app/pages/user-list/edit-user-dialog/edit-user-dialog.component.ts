import { Component, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { UserListItem, UserRole, UserUpdatePayload } from '../user-list.service';

export interface EditUserDialogData {
  user: UserListItem;
}

export function unicodeMaxLength(maxLength: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value ?? '';
    return Array.from(value).length <= maxLength ? null : { maxlength: { requiredLength: maxLength, actualLength: Array.from(value).length } };
  };
}

@Component({
  selector: 'app-edit-user-dialog',
  standalone: true,
  imports: [MatDialogModule, ReactiveFormsModule],
  templateUrl: './edit-user-dialog.component.html',
  styleUrl: './edit-user-dialog.component.css'
})
export class EditUserDialogComponent {
  private readonly formBuilder = inject(FormBuilder).nonNullable;
  readonly data = inject<EditUserDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject<MatDialogRef<EditUserDialogComponent, UserUpdatePayload | undefined>>(MatDialogRef);

  readonly form = this.formBuilder.group({
    username: this.formBuilder.control(this.data.user.username, [Validators.required, Validators.maxLength(100)]),
    email: this.formBuilder.control(this.data.user.email, [Validators.required, Validators.email]),
    role: this.formBuilder.control<UserRole>(
      this.data.user.role === 'admin' ? 'admin' : 'user',
      Validators.required
    ),
    department: this.formBuilder.control(this.data.user.department ?? ''),
    designation: this.formBuilder.control(this.data.user.designation ?? ''),
    phone: this.formBuilder.control(this.data.user.phone ?? ''),
    bio: this.formBuilder.control(this.data.user.bio ?? '', unicodeMaxLength(500)),
    isActive: this.formBuilder.control(this.data.user.isActive ?? false)
  });

  get bioCharacterCount(): number {
    return Array.from(this.form.controls.bio.value ?? '').length;
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.dialogRef.close(this.form.getRawValue());
  }
}
