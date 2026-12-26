import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialogComponent } from '../../shared/dialogs/confirm-dialog/confirm-dialog.component';
import { MenuComponent } from '../../shared/components/menu/menu.component';
import { SnackbarService } from '../../shared/services/snackbar.service';
import { TrashService, TrashedForm } from './trash.service';

@Component({
  selector: 'app-trash',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatIconModule, MenuComponent],
  templateUrl: './trash.component.html',
  styleUrl: './trash.component.css'
})
export class TrashComponent {
  private readonly trashService = inject(TrashService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly destroyRef = inject(DestroyRef);

  readonly forms = signal<TrashedForm[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.trashService.getTrash()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: forms => {
          this.forms.set(forms);
          this.isLoading.set(false);
        },
        error: error => {
          this.errorMessage.set(error.error?.error || 'Could not load trashed forms.');
          this.isLoading.set(false);
        }
      });
  }

  async restore(form: TrashedForm): Promise<void> {
    const confirmed = await firstValueFrom(this.dialog.open(ConfirmDialogComponent, {
      width: '440px',
      disableClose: true,
      panelClass: 'mat-dialog-clean',
      data: {
        title: 'Restore form',
        message: `Restore "${form.displayName || form.name}"?`,
        type: 'info',
        confirmText: 'Restore',
        cancelText: 'Cancel'
      }
    }).afterClosed());
    if (!confirmed) return;

    this.trashService.restore(form.name).subscribe({
      next: response => {
        this.snackbar.success(response.message || 'Form restored');
        this.load();
      },
      error: error => this.snackbar.error(error.error?.error || 'Could not restore form')
    });
  }

  async permanentlyDelete(form: TrashedForm): Promise<void> {
    const confirmed = await firstValueFrom(this.dialog.open(ConfirmDialogComponent, {
      width: '440px',
      disableClose: true,
      panelClass: 'mat-dialog-clean',
      data: {
        title: 'Delete permanently',
        message: `Permanently delete "${form.displayName || form.name}" and its associated responses? This cannot be undone.`,
        type: 'danger',
        confirmText: 'Delete permanently',
        cancelText: 'Cancel'
      }
    }).afterClosed());
    if (!confirmed) return;

    this.trashService.permanentlyDelete(form.name).subscribe({
      next: response => {
        this.snackbar.success(response.message || 'Form permanently deleted');
        this.load();
      },
      error: error => this.snackbar.error(error.error?.error || 'Could not permanently delete form')
    });
  }

  formatDate(value?: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
  }
}
