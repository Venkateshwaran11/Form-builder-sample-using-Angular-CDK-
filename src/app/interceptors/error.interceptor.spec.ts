import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { AuthService } from '../core/analytics/services/auth.service';
import { SnackbarService } from '../shared/services/snackbar.service';
import { errorInterceptor } from './error.interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpTestingController: HttpTestingController;
  let sessionDialogOpen: jasmine.Spy;
  let snackbarError: jasmine.Spy;

  beforeEach(() => {
    sessionDialogOpen = jasmine.createSpy('open').and.returnValue({
      afterClosed: () => of(true)
    });
    snackbarError = jasmine.createSpy('error');

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        {
          provide: MatDialog,
          useValue: { open: sessionDialogOpen }
        },
        {
          provide: AuthService,
          useValue: { getAuthToken: () => 'fresh-token' }
        },
        {
          provide: SnackbarService,
          useValue: { error: snackbarError }
        }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTestingController.verify());

  it('retries the failed request with the re-login token after session recovery', () => {
    let response: unknown;
    http.get('/api/forms/dashboard').subscribe(value => response = value);

    httpTestingController.expectOne('/api/forms/dashboard').flush(
      { message: 'Session expired' },
      { status: 401, statusText: 'Unauthorized' }
    );

    const retriedRequest = httpTestingController.expectOne('/api/forms/dashboard');
    expect(retriedRequest.request.headers.get('Authorization')).toBe('Bearer fresh-token');
    retriedRequest.flush({ forms: [] });

    expect(response).toEqual({ forms: [] });
    expect(sessionDialogOpen).toHaveBeenCalledTimes(1);
  });

  it('does not open the session dialog for a forbidden request', () => {
    let responseStatus = 0;
    http.get('/api/forms/admin/overview').subscribe({
      error: error => responseStatus = error.status
    });

    httpTestingController.expectOne('/api/forms/admin/overview').flush(
      { message: 'Administrator access required' },
      { status: 403, statusText: 'Forbidden' }
    );

    expect(responseStatus).toBe(403);
    expect(sessionDialogOpen).not.toHaveBeenCalled();
    expect(snackbarError).toHaveBeenCalledWith('Administrator access required');
  });
});
