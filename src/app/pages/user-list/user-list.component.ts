import { Component } from '@angular/core';
import { MenuComponent } from '../../shared/components/menu/menu.component';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [MenuComponent],
  templateUrl: './user-list.component.html',
  styleUrl: './user-list.component.css'
})
export class UserListComponent {

}
