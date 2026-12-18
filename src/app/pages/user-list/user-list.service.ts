import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface UserListItem {
  _id: string;
  username: string;
  email: string;
  role?: string;
  department?: string;
  designation?: string;
  isActive?: boolean;
  lastLogin?: string;
  phone?: string;
  bio?: string;
}

export type UserRole = 'user' | 'admin';

export interface UserUpdatePayload {
  username: string;
  email: string;
  role: UserRole;
  department: string;
  designation: string;
  phone: string;
  bio: string;
  isActive: boolean;
}

export interface UsersResponse {
  users: UserListItem[];
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
}

@Injectable({ providedIn: 'root' })
export class UserListService {
  private readonly http = inject(HttpClient);

  getAllUsers(): Observable<UsersResponse> {
    return this.http.get<UsersResponse>(`${environment.apiUrl}/users/getAllUsers`);
  }

  updateUser(id: string, updates: UserUpdatePayload): Observable<{ user: UserListItem }> {
    return this.http.put<{ user: UserListItem }>(
      `${environment.apiUrl}/users/${encodeURIComponent(id)}`,
      updates
    );
  }
}
