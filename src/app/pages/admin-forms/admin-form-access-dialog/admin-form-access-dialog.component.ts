import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmDialogComponent } from '../../../shared/dialogs/confirm-dialog/confirm-dialog.component';
import { FormService } from '../../../shared/services/form.service';
import { SnackbarService } from '../../../shared/services/snackbar.service';
import { AdminFormAssignment } from '../admin-forms.service';

export interface AdminFormAccessDialogData {
  formId: string;
  formName: string;
  assignments: AdminFormAssignment[];
}

@Component({
  selector: 'app-admin-form-access-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, MatIconModule],
  templateUrl: './admin-form-access-dialog.component.html',
  styleUrl: './admin-form-access-dialog.component.css'
})
export class AdminFormAccessDialogComponent {
  private readonly data = inject<AdminFormAccessDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AdminFormAccessDialogComponent>);
  private readonly formService = inject(FormService);
  private readonly snackbar = inject(SnackbarService);
  private readonly confirmDialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly formName = this.data.formName;
  readonly assignments = signal<AdminFormAssignment[]>(this.data.assignments);
  readonly email = signal('');
  readonly isLoading = signal(false);
  selectedRole: 'editor' | 'viewer' | 'respondent' = 'editor';
  private hasChanges = false;

  assignUser(form: NgForm): void {
    if (form.invalid || this.isLoading()) {
      form.control.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.formService.assignUser({
      email: this.email().trim(),
      role: this.selectedRole,
      formId: this.data.formId
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response: any) => {
        this.assignments.set(response.assignedUserList || []);
        this.hasChanges = true;
        this.email.set('');
        this.selectedRole = 'editor';
        form.resetForm({ email: '', role: 'editor' });
        this.isLoading.set(false);
        this.snackbar.success('Form access updated.');
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error assigning form access', error);
        this.isLoading.set(false);
        this.snackbar.error(error.error?.error || 'Could not assign form access.');
      }
    });
  }

  removeUser(user: AdminFormAssignment): void {
    if (user.role === 'owner' || this.isLoading()) {
      return;
    }

    this.confirmDialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Remove form access',
        message: `Remove ${user.userEmail} from ${this.formName}? They will lose access to this form.`,
        confirmText: 'Remove access',
        cancelText: 'Cancel',
        type: 'danger'
      },
      width: '420px',
      disableClose: true,
      panelClass: 'mat-dialog-clean'
    }).afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed: boolean) => {
        if (confirmed) {
          this.revokeAccess(user);
        }
      });
  }

  close(): void {
    this.dialogRef.close(this.hasChanges);
  }

  private revokeAccess(user: AdminFormAssignment): void {
    this.isLoading.set(true);
    this.formService.unassignUser({
      formId: this.data.formId,
      userId: user.userId,
      email: user.userEmail
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response: any) => {
        this.assignments.set(response.assignedUserList || []);
        this.hasChanges = true;
        this.isLoading.set(false);
        this.snackbar.success('Form access removed.');
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error removing form access', error);
        this.isLoading.set(false);
        this.snackbar.error(error.error?.error || 'Could not remove form access.');
      }
    });
  }
}
