import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, tick } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { HomeComponent } from './home.component';
import { SnackbarService } from '../../shared/services/snackbar.service';
import { environment } from '../../../environments/environment';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let httpTestingController: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: MatDialog,
          useValue: { open: () => ({ afterClosed: () => of(false) }) }
        },
        {
          provide: SnackbarService,
          useValue: { success: () => {}, error: () => {} }
        }
      ]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTestingController.verify());

  it('should create', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    httpTestingController.expectOne(`${environment.apiUrl}/forms/dashboard`).flush({
      forms: [],
      summary: {},
      responseTrend: []
    });

    expect(component).toBeTruthy();
  }));

  it('should retry the dashboard request and update forms after a failed request', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);

    httpTestingController.expectOne(`${environment.apiUrl}/forms/dashboard`).flush(
      { error: 'Initial load failed.' },
      { status: 403, statusText: 'Forbidden' }
    );
    expect(component.errorMessage()).toBe('Initial load failed.');
    expect(component.isLoading).toBe(false);

    fixture.detectChanges();
    const retryButton = fixture.nativeElement.querySelector(
      '.dashboard-error button[aria-label="Retry loading forms"]'
    ) as HTMLButtonElement;
    expect(retryButton).withContext('Retry button should be visible').toBeTruthy();
    retryButton.click();
    tick(0);

    const retriedRequest = httpTestingController.expectOne(`${environment.apiUrl}/forms/dashboard`);
    expect(retriedRequest.request.method).toBe('GET');

    const forms = [{ name: 'contact', displayName: 'Contact Form' }];
    retriedRequest.flush({
      forms,
      summary: { totalForms: 1 },
      responseTrend: []
    });

    expect(component.forms()).toEqual(forms);
    expect(component.errorMessage()).toBeNull();
    expect(component.isLoading).toBe(false);
  }));
});
