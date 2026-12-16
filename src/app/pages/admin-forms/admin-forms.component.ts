import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { Column, GridOption } from 'angular-slickgrid';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, debounce, switchMap, timer } from 'rxjs';
import { MenuComponent } from '../../shared/components/menu/menu.component';
import { SlickgridComponent } from '../../shared/components/slickgrid/slickgrid.component';
import {
  AdminFormRow,
  AdminFormsQuery,
  AdminFormsResponse,
  AdminFormsService,
  FormOwnershipFilter
} from './admin-forms.service';
import { AdminFormAccessDialogComponent } from './admin-form-access-dialog/admin-form-access-dialog.component';

@Component({
  selector: 'app-admin-forms',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, MatIconModule, MenuComponent, SlickgridComponent],
  templateUrl: './admin-forms.component.html',
  styleUrl: './admin-forms.component.css'
})
export class AdminFormsComponent {
  private readonly adminFormsService = inject(AdminFormsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly requests = new Subject<{ query: AdminFormsQuery; debounceMs: number }>();

  readonly forms = signal<AdminFormRow[]>([]);
  readonly summary = signal({ totalForms: 0, draftForms: 0, publishedForms: 0 });
  readonly pagination = signal({ page: 1, pageSize: 10, total: 0, totalPages: 0 });
  readonly requestedPage = signal(1);
  readonly pageSize = signal(10);
  readonly searchQuery = signal('');
  readonly ownership = signal<FormOwnershipFilter>('all');
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly hasPreviousPage = computed(() => this.pagination().page > 1);
  readonly hasNextPage = computed(() => this.pagination().page < this.pagination().totalPages);

  readonly columnDefinitions: Column<AdminFormRow>[] = [
    {
      id: 'edit',
      name: 'Edit',
      field: '_id',
      sortable: false,
      filterable: false,
      excludeFromExport: true,
      width: 58,
      minWidth: 58,
      maxWidth: 58,
      formatter: () => '<button type="button" class="user-edit-action admin-form-edit-action" aria-label="Edit form" title="Edit form"><svg class="user-edit-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4"></path><path d="m4 20 4-1L20 7l-3-3L5 16l-1 4Z"></path></svg></button>',
      onCellClick: (event, args) => {
        const target = event.target;
        if (target instanceof Element && target.closest('.admin-form-edit-action')) {
          this.router.navigate(['/builder', args.dataContext._id]);
        }
      }
    },
    { id: 'name', name: 'Form name', field: 'displayName', minWidth: 170 },
    { id: 'fieldCount', name: 'Fields', field: 'fieldCount', minWidth: 75, maxWidth: 90 },
    { id: 'responseCount', name: 'Responses', field: 'responseCount', minWidth: 90, maxWidth: 110 },
    {
      id: 'viewResponses',
      name: 'View responses',
      field: '_id',
      sortable: false,
      filterable: false,
      excludeFromExport: true,
      cssClass: 'admin-form-response-cell',
      width: 110,
      minWidth: 110,
      maxWidth: 110,
      formatter: () => '<button type="button" class="admin-form-responses-action" aria-label="View responses" title="View responses"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5"></path><path d="M4 19h17"></path><path d="M8 16v-4"></path><path d="M13 16V8"></path><path d="M18 16v-7"></path></svg>View</button>',
      onCellClick: (event, args) => {
        const target = event.target;
        if (target instanceof Element && target.closest('.admin-form-responses-action')) {
          this.router.navigate(['/responses', args.dataContext._id], {
            queryParams: { returnTo: '/admin/forms' }
          });
        }
      }
    },
    {
      id: 'createdAt',
      name: 'Created',
      field: 'createdAt',
      minWidth: 120,
      formatter: (_row, _cell, value) => this.formatDate(value)
    },
    {
      id: 'updatedAt',
      name: 'Modified',
      field: 'updatedAt',
      minWidth: 120,
      formatter: (_row, _cell, value) => this.formatDate(value)
    },
    {
      id: 'status',
      name: 'Status',
      field: 'status',
      minWidth: 95,
      formatter: (_row, _cell, value) => typeof value === 'string'
        ? value.charAt(0).toUpperCase() + value.slice(1)
        : 'Unknown'
    },
    {
      id: 'assignedUsers',
      name: 'Assigned users',
      field: 'assignedUsers',
      minWidth: 220
    },
    {
      id: 'access',
      name: 'Access',
      field: '_id',
      sortable: false,
      filterable: false,
      excludeFromExport: true,
      width: 90,
      minWidth: 90,
      maxWidth: 90,
      formatter: () => '<button type="button" class="admin-form-access-action" aria-label="Manage form access" title="Manage access">Manage</button>',
      onCellClick: (event, args) => {
        const target = event.target;
        if (target instanceof Element && target.closest('.admin-form-access-action')) {
          this.openAccessDialog(args.dataContext);
        }
      }
    },
    {
      id: 'latestVersion',
      name: 'Form version',
      field: 'latestVersion',
      minWidth: 105,
      formatter: (_row, _cell, value) => typeof value === 'number' && value > 0 ? `v${value}` : 'Draft'
    },
    { id: 'createdByName', name: 'Created by', field: 'createdByName', minWidth: 140 },
    { id: 'modifiedByName', name: 'Last modified by', field: 'modifiedByName', minWidth: 160 }
  ];

  readonly gridOptions: GridOption = {
    datasetIdPropertyName: '_id',
    enableAutoResize: true,
    enablePagination: false,
    enableSorting: false,
    enableFiltering: false,
    showHeaderRow: false,
    gridHeight: 500,
    autoResize: {
      container: '#admin-forms-grid-container',
      calculateAvailableSizeBy: 'container',
      resizeDetection: 'container'
    }
  };

  constructor() {
    this.requests
      .pipe(
        debounce(({ debounceMs }) => timer(debounceMs)),
        switchMap(({ query }) => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
          return this.adminFormsService.getForms(query).pipe(
            catchError((error: HttpErrorResponse) => {
              console.error('Error loading admin forms', error);
              this.errorMessage.set(error.error?.error || 'Could not load forms. Please try again.');
              this.isLoading.set(false);
              return EMPTY;
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((response: AdminFormsResponse) => {
        this.forms.set(response.forms);
        this.summary.set(response.summary);
        this.pagination.set(response.pagination);
        this.isLoading.set(false);
      });

    this.loadForms();
  }

  get firstVisibleRow(): number {
    return this.pagination().total === 0
      ? 0
      : (this.pagination().page - 1) * this.pagination().pageSize + 1;
  }

  get lastVisibleRow(): number {
    return Math.min(this.pagination().page * this.pagination().pageSize, this.pagination().total);
  }

  onSearchChange(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) {
      return;
    }
    this.searchQuery.set(event.target.value);
    this.requestedPage.set(1);
    this.loadForms(300);
  }

  onOwnershipChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) {
      return;
    }
    this.ownership.set(event.target.value as FormOwnershipFilter);
    this.requestedPage.set(1);
    this.loadForms();
  }

  onPageSizeChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) {
      return;
    }
    this.pageSize.set(Number(event.target.value));
    this.requestedPage.set(1);
    this.loadForms();
  }

  goToPreviousPage(): void {
    if (this.hasPreviousPage()) {
      this.requestedPage.set(this.pagination().page - 1);
      this.requestForms();
    }
  }

  goToNextPage(): void {
    if (this.hasNextPage()) {
      this.requestedPage.set(this.pagination().page + 1);
      this.requestForms();
    }
  }

  loadForms(debounceMs = 0): void {
    this.requestedPage.set(1);
    this.requestForms(debounceMs);
  }

  retryLoad(): void {
    this.requestedPage.set(this.pagination().page || 1);
    this.requestForms();
  }

  private openAccessDialog(form: AdminFormRow): void {
    this.dialog
      .open(AdminFormAccessDialogComponent, {
        data: {
          formId: form._id,
          formName: form.displayName || form.name,
          assignments: form.assignments
        },
        width: '560px',
        maxWidth: '96vw',
        panelClass: 'mat-dialog-clean'
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((changed: boolean | undefined) => {
        if (changed) {
          this.requestForms();
        }
      });
  }

  private requestForms(debounceMs = 0): void {
    this.requests.next({
      debounceMs,
      query: {
        page: this.requestedPage(),
        pageSize: this.pageSize(),
        search: this.searchQuery().trim(),
        ownership: this.ownership()
      }
    });
  }

  private formatDate(value: unknown): string {
    if (typeof value !== 'string' || !value) {
      return '—';
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
  }
}
