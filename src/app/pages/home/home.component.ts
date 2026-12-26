import { Component, OnInit, OnDestroy, inject, signal, computed, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { BehaviorSubject, Subscription, debounce, firstValueFrom, retry, switchMap, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../../shared/dialogs/confirm-dialog/confirm-dialog.component';
import { AuthService } from '../../core/analytics/services/auth.service';
import { SnackbarService } from '../../shared/services/snackbar.service';
import { FormTemplateService, FormTemplate } from '../../shared/services/form-template.service';
import { TemplateGalleryDialogComponent } from '../../shared/dialogs/template-gallery-dialog/template-gallery-dialog.component';
import { MenuComponent } from '../../shared/components/menu/menu.component';

interface DashboardSummary {
  totalForms: number;
  draftForms: number;
  publishedForms: number;
  archivedForms: number;
  totalResponses: number;
  activeUsers: number | null;
}

interface ResponseTrendPoint {
  date: string;
  count: number;
}

interface DashboardResponse {
  forms: any[];
  summary?: Partial<DashboardSummary>;
  responseTrend?: ResponseTrendPoint[];
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, MatIconModule, FormsModule,MenuComponent ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private router = inject(Router);
  apiUrl = environment.apiUrl;
  private snackbar = inject(SnackbarService)
  forms = signal<any[]>([]);
  summary = signal<DashboardSummary>({
    totalForms: 0,
    draftForms: 0,
    publishedForms: 0,
    archivedForms: 0,
    totalResponses: 0,
    activeUsers: null
  });
  responseTrend = signal<ResponseTrendPoint[]>([]);
  responseTrendTotal = computed(() => this.responseTrend().reduce((total, point) => total + point.count, 0));
  responseTrendMax = computed(() => Math.max(0, ...this.responseTrend().map(point => point.count)));
  searchQuery = signal<string>('');
  errorMessage = signal<string | null>(null);
  statusFilter = signal('all');
  ownershipFilter = signal('all');
  dateField = signal<'created' | 'modified'>('created');
  dateFrom = signal('');
  dateTo = signal('');
  isLoading: boolean = true;
  searchSubject = new BehaviorSubject<string>('');
  private searchSubscription?: Subscription;

  // filteredForms = computed(() => {
  //   const query = this.searchQuery().toLowerCase();
  //   const allForms = this.forms();
  //   if (!query) return allForms;

  //   return allForms.filter(f =>
  //     f.displayName?.toLowerCase().includes(query) ||
  //     f.name?.toLowerCase().includes(query)
  //   );
  // });

  formCount = signal(0);
  copiedFormId = signal<string | null>(null);
  private copiedStateTimeout?: ReturnType<typeof setTimeout>;
  destroy$ = inject(DestroyRef);
  private dialog = inject(MatDialog);
  private authService = inject(AuthService);
  isAdmin = computed(() => this.authService.currentUser()?.role === 'admin');
  private templateService = inject(FormTemplateService);
  templates = this.templateService.getTemplates();
  ngOnInit() {
    this.searchSubject.pipe(takeUntilDestroyed(this.destroy$),
      debounce((query) => (query === '' ? timer(0) : timer(300))),
      switchMap((query) => {
        this.isLoading = true;
        this.errorMessage.set(null);
        this.responseTrend.set([]);
        let params = new HttpParams()
          .set('name', query)
          .set('status', this.statusFilter())
          .set('ownership', this.ownershipFilter())
          .set('dateField', this.dateField());
        if (this.dateFrom()) {
          params = params.set('from', this.dateFrom());
        }
        if (this.dateTo()) {
          params = params.set('to', this.dateTo());
        }
        return this.http.get<DashboardResponse>(`${this.apiUrl}/forms/dashboard`, { params }).pipe(
          retry({
            count: 3,
            delay: (error) => {
              if (error.status === 401 || error.status === 403) {
                throw error;
              }
              console.log('Retrying...', error.status);
              return timer(2000);
            }
          })
        );
      })
    ).subscribe({
      next: (data) => {
        this.forms.set(data.forms || []);
        this.summary.set({
          totalForms: 0,
          draftForms: 0,
          publishedForms: 0,
          archivedForms: 0,
          totalResponses: 0,
          activeUsers: null,
          ...(data.summary ?? {})
        });
        this.responseTrend.set(data.responseTrend || []);
        this.formCount.set(this.summary().totalForms);
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error loading forms', err);
        this.errorMessage.set(err.error?.error || 'Could not load forms. Please try again.');
        this.isLoading = false;
      }
    });
  }

  loadForms() {
    this.searchSubject.next(this.searchQuery());
  }

  retryLoad() {
    this.loadForms();
  }

  onFilterChange(): void {
    this.searchSubject.next(this.searchQuery());
  }

  responseBarHeight(count: number): number {
    const maxCount = this.responseTrendMax();
    return maxCount === 0 ? 0 : (count / maxCount) * 100;
  }

  responseTrendDayLabel(date: string): string {
    const parsedDate = new Date(`${date}T12:00:00Z`);
    return Number.isNaN(parsedDate.getTime())
      ? ''
      : new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' }).format(parsedDate);
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('all');
    this.ownershipFilter.set('all');
    this.dateField.set('created');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.searchSubject.next('');
  }

  onSearchChange(value: string) {
    this.searchQuery.set(value);
    this.searchSubject.next(value);
  }

  clearSearch() {
    this.searchQuery.set('');
    this.searchSubject.next('');
  }

  createNewForm() {
    this.router.navigate(['/builder/new']);
  }

  openTemplateGallery() {
    const ref = this.dialog.open(TemplateGalleryDialogComponent, {
      width: '980px',
      maxWidth: '96vw',
      panelClass: 'mat-dialog-clean',
      data: {}
    });

    ref.afterClosed().subscribe((selected: FormTemplate | null) => {
      if (selected) {
        this.useTemplate(selected);
      }
    });
  }

  useTemplate(tmpl: any) {
    if (!tmpl || tmpl.id === 'blank') {
      this.createNewForm();
    } else {
      this.router.navigate(['/builder/new'], { queryParams: { template: tmpl.id } });
    }
  }

  editForm(form: any) {
    this.router.navigate(['/builder', form._id || form.name]);
  }

  viewResponses(form: any) {
    this.router.navigate(['/responses', form._id || form.name]);
  }

  shareForm(form: any, event: Event) {
    event.stopPropagation();
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/f', form._id || form.name])
    );
    window.open(url, '_blank');
  }

  async deleteForm(form: any, event: Event) {
    event.stopPropagation();
    const result = this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Move Form to Trash',
        message: `Move "${form.displayName || form.name}" and its associated responses to trash?`,
        type: 'danger',
        confirmText: 'Move to Trash',
        cancelText: 'Cancel'
      },
      width: '440px',
      disableClose: true,
      panelClass: 'mat-dialog-clean'
    })
    const isConfirmed = await firstValueFrom(result.afterClosed());
    if (isConfirmed) {
      this.http.delete(`${this.apiUrl}/forms/${encodeURIComponent(form.name)}`).subscribe({
        next: (response: any) => {
          this.snackbar.success(response?.message || 'Form moved to trash');
          this.loadForms();
        },
        error: (err) => this.snackbar.error(err.error?.error || 'Could not move form to trash')
      });
    }
  }

  async copyToClipBoard(form: any, event: Event) {
    event.stopPropagation();
    const formId = form._id || form.name;
    const copyText = window.location.origin + this.router.serializeUrl(
      this.router.createUrlTree(['/f', formId])
    );
    await navigator.clipboard.writeText(copyText);
    this.snackbar.success("Response form link copied to clipboard",3000);
    this.copiedFormId.set(formId);
    if (this.copiedStateTimeout) {
      clearTimeout(this.copiedStateTimeout);
    }
    this.copiedStateTimeout = setTimeout(() => {
      this.copiedFormId.set(null);
    }, 5000);
  }

  ngOnDestroy() {
    if (this.searchSubscription) {
      this.searchSubscription.unsubscribe();
    }
    if (this.copiedStateTimeout) {
      clearTimeout(this.copiedStateTimeout);
    }
  }
}
