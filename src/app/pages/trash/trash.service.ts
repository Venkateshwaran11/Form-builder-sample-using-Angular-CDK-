import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface TrashedForm {
  _id?: string;
  name: string;
  displayName?: string;
  deletedAt?: string | null;
  deletedBy?: string | null;
  purgeAt?: string | null;
  [key: string]: unknown;
}

@Injectable({ providedIn: 'root' })
export class TrashService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/forms`;

  getTrash(): Observable<TrashedForm[]> {
    return this.http.get<TrashedForm[]>(`${this.apiUrl}/trash`);
  }

  restore(name: string): Observable<{ message: string; form?: Partial<TrashedForm> }> {
    return this.http.post<{ message: string; form?: Partial<TrashedForm> }>(
      `${this.apiUrl}/${encodeURIComponent(name)}/restore`,
      {}
    );
  }

  permanentlyDelete(name: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/trash/${encodeURIComponent(name)}`
    );
  }
}
