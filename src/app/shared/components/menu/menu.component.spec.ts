import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { MenuComponent } from './menu.component';

@Component({
  standalone: true,
  template: ''
})
class TestRouteComponent {}

describe('MenuComponent', () => {
  let component: MenuComponent;
  let fixture: ComponentFixture<MenuComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuComponent],
      providers: [
        provideRouter([
          { path: 'users', component: TestRouteComponent },
          { path: 'dashboard', component: TestRouteComponent },
          { path: 'builder/:id', component: TestRouteComponent },
          { path: 'api-docs', component: TestRouteComponent }
        ])
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MenuComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('tracks the active menu item after route navigation', async () => {
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/users');
    expect(component.activeItem()).toBe('userList');

    await router.navigateByUrl('/builder/form-123?ai=true');
    expect(component.activeItem()).toBe('builder');

    await router.navigateByUrl('/dashboard');
    expect(component.activeItem()).toBe('all-forms');
  });
});
