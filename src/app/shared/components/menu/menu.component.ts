import { Component, DestroyRef, Input, Output, EventEmitter, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, RouterModule, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../../core/analytics/services/auth.service';

export interface MenuItem {
  id: string;
  label: string;
  icon: string;
  route?: string;
  adminOnly?: boolean;
  badge?: string | number;
  action?: string;
}

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatButtonModule],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.css'
})
export class MenuComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly authService = inject(AuthService);

  @Input() formCount: number = 0;
  @Output() createNewForm = new EventEmitter<void>();
  @Output() openTemplateGallery = new EventEmitter<void>();
  @Output() filterChanged = new EventEmitter<string>();

  isCollapsed = signal<boolean>(false);
  activeItem = signal<string>('');
  showAddMenuDropdown = signal<boolean>(false);

  mainNavItems: MenuItem[] = [
    { id: 'all-forms', label: 'My Forms', icon: 'dynamic_form', route: '/dashboard' },
    { id: 'templates', label: 'Templates', icon: 'dashboard_customize', action: 'templates' },
    { id: 'builder', label: 'Form Builder', icon: 'edit_note', route: '/builder/new' },
    { id: 'adminForms', label: 'All Forms', icon: 'view_list', route: '/admin/forms', adminOnly: true },
    { id: 'userList', label: 'User List', icon: 'people', route: '/users', adminOnly: true },
    { id: 'api-docs', label: 'API Docs', icon: 'api', route: '/api-docs' },
  ];

  viewItems: MenuItem[] = [
    { id: 'recent', label: 'Recent', icon: 'schedule' },
    { id: 'starred', label: 'Starred', icon: 'star_outline', badge: 3 },
    { id: 'shared', label: 'Shared with me', icon: 'people_outline', badge: 2 },
    { id: 'archive', label: 'Archive & Trash', icon: 'delete_outline', route: '/trash' },
  ];

  folderItems = [
    { id: 'onboarding', label: 'Employee Onboarding', color: '#6366f1', count: 4 },
    { id: 'feedback', label: 'Customer Feedback', color: '#ec4899', count: 12 },
    { id: 'events', label: 'Event Registrations', color: '#10b981', count: 8 },
    { id: 'surveys', label: 'Surveys & Research', color: '#f59e0b', count: 6 },
  ];

  constructor() {
    this.updateActiveItem(this.router.url);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => this.updateActiveItem(event.urlAfterRedirects));
  }

  toggleCollapse(): void {
    this.isCollapsed.update(val => !val);
  }

  toggleAddDropdown(event?: Event): void {
    if (event) event.stopPropagation();
    this.showAddMenuDropdown.update(val => !val);
  }

  closeAddDropdown(): void {
    this.showAddMenuDropdown.set(false);
  }

  selectItem(item: MenuItem): void {
    if (item.action === 'templates') {
      if (this.openTemplateGallery.observed) {
        this.activeItem.set(item.id);
      }
      this.triggerTemplates();
    } else if (item.route) {
      this.router.navigate([item.route]);
    } else {
      this.activeItem.set(item.id);
    }
    this.filterChanged.emit(item.id);
  }

  selectFolder(folderId: string): void {
    this.activeItem.set('folder-' + folderId);
    this.filterChanged.emit('folder:' + folderId);
  }

  triggerCreate(): void {
    this.closeAddDropdown();
    if (this.createNewForm.observed) {
      this.createNewForm.emit();
    } else {
      this.router.navigate(['/builder/new']);
    }
  }

  triggerTemplates(): void {
    this.closeAddDropdown();
    if (this.openTemplateGallery.observed) {
      this.openTemplateGallery.emit();
    } else {
      this.router.navigate(['/dashboard']);
    }
  }

  triggerAiCreate(): void {
    this.closeAddDropdown();
    this.router.navigate(['/builder/new'], { queryParams: { ai: true } });
  }

  getUserInitial(user: any): string {
    const name = user?.username || user?.email || 'U';
    return name.charAt(0).toUpperCase();
  }

  private updateActiveItem(url: string): void {
    const path = url.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
    const builderRoute = path === '/builder' || path.startsWith('/builder/');
    const routeItem = this.mainNavItems.find((item) => item.route === path);
    const viewRouteItem = this.viewItems.find((item) => item.route === path);

    this.activeItem.set(builderRoute ? 'builder' : (routeItem?.id ?? viewRouteItem?.id ?? ''));
  }
}
