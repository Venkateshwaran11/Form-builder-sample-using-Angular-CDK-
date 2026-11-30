import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Column, Constants, Filters, GridOption } from 'angular-slickgrid';
import { AuthService } from '../../core/analytics/services/auth.service';
import { MenuComponent } from '../../shared/components/menu/menu.component';
import { SlickgridComponent } from '../../shared/components/slickgrid/slickgrid.component';
import { SnackbarService } from '../../shared/services/snackbar.service';
import { EditUserDialogComponent } from './edit-user-dialog/edit-user-dialog.component';
import { UserListItem, UserListService, UserUpdatePayload, UsersResponse } from './user-list.service';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MenuComponent, SlickgridComponent],
  templateUrl: './user-list.component.html',
  styleUrl: './user-list.component.css'
})
export class UserListComponent {
  private readonly userListService = inject(UserListService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);

  readonly users = signal<UserListItem[]>([]);
  readonly canManageUsers = computed(() => this.authService.currentUser()?.role === 'admin');
  readonly activeUsers = computed(() => this.users().filter((user) => user.isActive));
  readonly inactiveUsers = computed(() => this.users().filter((user) => !user.isActive));
  readonly counts = signal({ totalUsers: 0, activeUsers: 0, inactiveUsers: 0 });
  readonly searchQuery = signal('');
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly openUserPopover = signal<'active' | 'inactive' | null>(null);
  readonly isActiveUsersPopoverOpen = computed(() => this.openUserPopover() === 'active');
  readonly isInactiveUsersPopoverOpen = computed(() => this.openUserPopover() === 'inactive');

  readonly filteredUsers = computed(() => {
    const query = this.searchQuery().trim().toLocaleLowerCase();
    if (!query) {
      return this.users();
    }

    return this.users().filter((user) =>
      [
        user.username,
        user.email,
        user.role,
        user.department,
        user.designation,
        user.isActive ? 'active' : 'inactive'
      ]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLocaleLowerCase().includes(query))
    );
  });

  readonly columnDefinitions: Column<UserListItem>[] = [
    {
      id: 'username',
      name: 'Name',
      field: 'username',
      sortable: true,
      filterable: true,
      filter: { model: Filters['input'] },
      minWidth: 150
    },
    {
      id: 'email',
      name: 'Email',
      field: 'email',
      sortable: true,
      filterable: true,
      filter: { model: Filters['input'] },
      minWidth: 220
    },
    {
      id: 'role',
      name: 'Role',
      field: 'role',
      sortable: true,
      filterable: true,
      filter: { model: Filters['input'] },
      minWidth: 100
    },
    {
      id: 'department',
      name: 'Department',
      field: 'department',
      sortable: true,
      filterable: true,
      filter: { model: Filters['input'] },
      minWidth: 140
    },
    {
      id: 'designation',
      name: 'Designation',
      field: 'designation',
      sortable: true,
      filterable: true,
      filter: { model: Filters['input'] },
      minWidth: 140
    },
    {
      id: 'phone',
      name: 'Mobile',
      field: 'phone',
      sortable: true,
      filterable: true,
      filter: { model: Filters['input'] },
      minWidth: 140
    },
    {
      id: 'isActive',
      name: 'Status',
      field: 'isActive',
      sortable: true,
      filterable: true,
      filter: {
        model: Filters['singleSelect'],
        collection: [
          { value: true, label: 'Active' },
          { value: false, label: 'Inactive' }
        ],
        collectionOptions: { addBlankEntry: true }
      },
      minWidth: 100,
      formatter: (_row, _cell, value) => (value ? 'Active' : 'Inactive')
    },
    {
      id: 'lastLogin',
      name: 'Last login',
      field: 'lastLogin',
      sortable: true,
      filterable: true,
      filter: { model: Filters['input'] },
      minWidth: 150,
      formatter: (_row, _cell, value) => this.formatDate(value)
    },
    {
      id: 'actions',
      name: 'Edit',
      field: '_id',
      sortable: false,
      filterable: false,
      excludeFromExport: true,
      width: 90,
      minWidth: 90,
      maxWidth: 90,
      formatter: () => this.canManageUsers()
        ? '<button type="button" class="user-edit-action" aria-label="Edit user" title="Edit user"><svg class="user-edit-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4"></path><path d="m4 20 4-1L20 7l-3-3L5 16l-1 4Z"></path></svg></button>'
        : '',
      onCellClick: (event, args) => {
        const target = event.target;
        if (this.canManageUsers() && target instanceof Element && target.closest('.user-edit-action')) {
          this.openEditDialog(args.dataContext);
        }
      }
    }
  ];

  readonly gridOptions: GridOption = {
    datasetIdPropertyName: '_id',
    enableAutoResize: true,
    enablePagination: true,
    enableSorting: true,
    enableFiltering: true,
    showHeaderRow: false,
    gridMenu: { hideToggleFilterCommand: false },
    gridHeight: 380,
    pagination: { pageSize: 10, pageSizes: [10, 25, 50] },
    locales: {
      ...Constants.locales,
      TEXT_ITEMS_PER_PAGE: 'Rows per page',
      TEXT_ITEMS: 'forms'
    },
    autoResize: {
      container: '#users-grid-body',
      calculateAvailableSizeBy: 'container',
      resizeDetection: 'container'
    }
  };

  constructor() {
    this.loadUsers();
  }

  onSearchChange(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.searchQuery.set(event.target.value);
    }
  }

  toggleActiveUsersPopover(): void {
    this.toggleUserPopover('active');
  }

  toggleInactiveUsersPopover(): void {
    this.toggleUserPopover('inactive');
  }

  closeUserPopover(): void {
    this.openUserPopover.set(null);
  }

  getUserInitial(user: UserListItem): string {
    return (user.username || user.email || 'U').charAt(0).toUpperCase();
  }

  private openEditDialog(user: UserListItem): void {
    if (!this.canManageUsers()) {
      return;
    }

    this.dialog
      .open(EditUserDialogComponent, {
        data: { user },
        width: '620px',
        maxWidth: '96vw',
        panelClass: 'mat-dialog-clean'
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updates: UserUpdatePayload | undefined) => {
        if (!updates) {
          return;
        }

        this.userListService
          .updateUser(user._id, updates)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.snackbar.success('User updated successfully.');
              this.loadUsers();
            },
            error: (error: HttpErrorResponse) => {
              console.error('Error updating user', error);
              this.snackbar.error(error.error?.message || 'Could not update user.');
            }
          });
      });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeUserPopover();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.openUserPopover()) {
      return;
    }

    const target = event.target;
    if (target instanceof Element && !target.closest('.count-popover-anchor')) {
      this.closeUserPopover();
    }
  }

  loadUsers(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.closeUserPopover();

    this.userListService
      .getAllUsers()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: UsersResponse) => {
          this.users.set(response.users);
          this.counts.set({
            totalUsers: response.totalUsers,
            activeUsers: response.activeUsers,
            inactiveUsers: response.inactiveUsers
          });
          this.isLoading.set(false);
        },
        error: (error: { error?: { message?: string } }) => {
          console.error('Error loading users', error);
          this.errorMessage.set(error.error?.message || 'Could not load users. Please try again.');
          this.isLoading.set(false);
        }
      });
  }

  private formatDate(value: unknown): string {
    if (typeof value !== 'string' || !value) {
      return 'Never';
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Never' : date.toLocaleDateString();
  }

  private toggleUserPopover(type: 'active' | 'inactive'): void {
    this.openUserPopover.update((openType) => (openType === type ? null : type));
  }
}
