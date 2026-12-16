import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { environment } from '../../../environments/environment';

interface FormDetails {
  name: string;
  displayName: string;
}

interface FormResponse {
  submittedAt?: string;
  data?: Record<string, unknown>;
}

@Component({
  selector: 'app-responses',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: '../responses/responses.component.html',
  styleUrl: '../responses/responses.component.css'
})
export class ResponsesComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly apiUrl = environment.apiUrl;

  formId = '';
  readonly formDisplayName = signal('Loading form...');
  readonly responses = signal<FormResponse[]>([]);
  readonly searchQuery = signal('');
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly tableColumns = computed(() => {
    const keys = new Set<string>();
    this.responses().forEach(response => {
      Object.keys(response.data || {}).forEach(key => keys.add(key));
    });
    return Array.from(keys);
  });
  readonly filteredResponses = computed(() => {
    const query = this.searchQuery().trim().toLocaleLowerCase();
    if (!query) {
      return this.responses();
    }

    return this.responses().filter(response => {
      const values = this.tableColumns().map(column => this.formatData(response.data?.[column]));
      return [response.submittedAt || '', ...values]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query);
    });
  });
  readonly latestSubmission = computed(() => this.responses()[0]?.submittedAt || null);

  private readonly returnPath: string;

  constructor() {
    this.returnPath = this.route.snapshot.queryParamMap.get('returnTo') === '/admin/forms'
      ? '/admin/forms'
      : '/dashboard';
  }

  ngOnInit(): void {
    this.formId = this.route.snapshot.paramMap.get('id') || '';
    if (!this.formId) {
      this.errorMessage.set('A form was not specified.');
      this.isLoading.set(false);
      return;
    }
    this.loadFormData();
  }

  loadFormData(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.http.get<FormDetails>(`${this.apiUrl}/forms/${this.formId}`).subscribe({
      next: form => {
        if (!form) {
          this.errorMessage.set('The requested form could not be found.');
          this.isLoading.set(false);
          return;
        }
        this.formDisplayName.set(form.displayName || form.name || this.formId);
        this.loadResponses( this.formId);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading form details', error);
        this.errorMessage.set(error.error?.error || 'Could not load this form. Please try again.');
        this.isLoading.set(false);
      }
    });
  }

  goBack(): void {
    this.router.navigateByUrl(this.returnPath);
  }

  onSearchChange(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.searchQuery.set(event.target.value);
    }
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  formatData(value: unknown): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    if (Array.isArray(value)) {
      if (value.length === 0) {
        return '0 rows';
      }
      const summaries = value.map(row => {
        if (typeof row === 'object' && row !== null) {
          const values = Object.values(row).filter(item => item !== '' && item !== null && item !== undefined);
          return values.join(' / ');
        }
        return String(row);
      }).filter(Boolean);
      return `${value.length} ${value.length === 1 ? 'row' : 'rows'}: ${summaries.join(', ')}`;
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  }

  private loadResponses(formName: string): void {
    this.http.get<FormResponse[]>(`${this.apiUrl}/responses/${encodeURIComponent(formName)}`).subscribe({
      next: responses => {
        this.responses.set(responses);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading responses', error);
        this.errorMessage.set(error.error?.error || 'Could not load responses. Please try again.');
        this.isLoading.set(false);
      }
    });
  }
}
