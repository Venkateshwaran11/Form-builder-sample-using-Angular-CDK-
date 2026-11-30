import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER } from 'rxjs';

import { UserListComponent } from './user-list.component';
import { UserListItem, UserListService } from './user-list.service';

describe('UserListComponent', () => {
  let component: UserListComponent;
  let fixture: ComponentFixture<UserListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserListComponent],
      providers: [
        {
          provide: UserListService,
          useValue: { getAllUsers: () => NEVER }
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(UserListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('filters users by name, email, department, and active status', () => {
    const users: UserListItem[] = [
      {
        _id: '1',
        username: 'Alex Morgan',
        email: 'alex@example.com',
        department: 'Engineering',
        isActive: true
      },
      {
        _id: '2',
        username: 'Jordan Lee',
        email: 'jordan@example.com',
        department: 'Design',
        isActive: false
      }
    ];

    component.users.set(users);
    component.searchQuery.set('alex');
    expect(component.filteredUsers()).toEqual([users[0]]);

    component.searchQuery.set('example.com');
    expect(component.filteredUsers()).toEqual(users);

    component.searchQuery.set('design');
    expect(component.filteredUsers()).toEqual([users[1]]);

    component.searchQuery.set('inactive');
    expect(component.filteredUsers()).toEqual([users[1]]);
  });

  it('opens a popover listing active users when the active count is clicked', () => {
    component.users.set([
      {
        _id: '1',
        username: 'Alex Morgan',
        email: 'alex@example.com',
        isActive: true
      },
      {
        _id: '2',
        username: 'Jordan Lee',
        email: 'jordan@example.com',
        isActive: false
      }
    ]);
    component.counts.set({ totalUsers: 2, activeUsers: 1, inactiveUsers: 1 });

    component.isLoading.set(false);
    fixture.detectChanges();
    const activeCountButton = fixture.nativeElement.querySelector('.count-card-button') as HTMLButtonElement;
    activeCountButton.click();
    fixture.detectChanges();

    const popover = fixture.nativeElement.querySelector('#active-users-popover') as HTMLElement;
    expect(popover.textContent).toContain('Alex Morgan');
    expect(popover.textContent).not.toContain('Jordan Lee');
  });

  it('opens a popover listing inactive users when the inactive count is clicked', () => {
    component.users.set([
      {
        _id: '1',
        username: 'Alex Morgan',
        email: 'alex@example.com',
        isActive: true
      },
      {
        _id: '2',
        username: 'Jordan Lee',
        email: 'jordan@example.com',
        isActive: false
      }
    ]);
    component.counts.set({ totalUsers: 2, activeUsers: 1, inactiveUsers: 1 });

    component.isLoading.set(false);
    fixture.detectChanges();
    const inactiveCountButton = fixture.nativeElement.querySelectorAll('.count-card-button')[1] as HTMLButtonElement;
    inactiveCountButton.click();
    fixture.detectChanges();

    const popover = fixture.nativeElement.querySelector('#inactive-users-popover') as HTMLElement;
    expect(popover.textContent).toContain('Jordan Lee');
    expect(popover.textContent).not.toContain('Alex Morgan');
  });
});
