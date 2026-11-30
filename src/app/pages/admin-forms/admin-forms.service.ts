import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type FormOwnershipFilter = 'all' | 'owned' | 'shared' | 'not-owned';

export interface AdminFormsQuery {
  page: number;
  pageSize: number;
  search: string;
  ownership: FormOwnershipFilter;
}

export interface AdminFormAssignment {
  userId: string;
  userEmail: string;
  role: string;
}

export interface AdminFormRow {
  _id: string;
  name: string;
  displayName: string;
  fieldCount: number;
  responseCount: number;
  createdAt: string;
  updatedAt: string;
  status: string;
  assignedUsers: string;
  assignments: AdminFormAssignment[];
  latestVersion: number;
  currentPublishedVersion: number | null;
  createdByName: string;
  modifiedByName: string;
}

export interface AdminFormsResponse {
  forms: AdminFormRow[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalForms: number;
    draftForms: number;
    publishedForms: number;
  };
}

@Injectable({ providedIn: 'root' })
export class AdminFormsService {
  private readonly http = inject(HttpClient);

  getForms(query: AdminFormsQuery): Observable<AdminFormsResponse> {
    const params = new HttpParams()
      .set('page', query.page)
      .set('pageSize', query.pageSize)
      .set('search', query.search)
      .set('ownership', query.ownership);

    return this.http.get<AdminFormsResponse>(
      `${environment.apiUrl}/forms/admin/overview`,
      { params }
    );
  }
}
