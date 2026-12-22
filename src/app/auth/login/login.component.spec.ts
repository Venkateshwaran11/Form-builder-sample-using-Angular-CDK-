import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent, NoopAnimationsModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show retry timing for a throttled login', () => {
    const error = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '90' })
    });

    expect(component.getLoginErrorMessage(error))
      .toBe('Too many login attempts. Please try again in 2 minutes.');
  });

  it('should show a fallback throttling message without retry timing', () => {
    const error = new HttpErrorResponse({ status: 429 });

    expect(component.getLoginErrorMessage(error))
      .toBe('Too many login attempts. Please wait and try again later.');
  });

  it('should preserve backend login error messages', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'Invalid password' }
    });

    expect(component.getLoginErrorMessage(error)).toBe('Invalid password');
  });
});
