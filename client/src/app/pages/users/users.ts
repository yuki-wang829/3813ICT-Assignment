import {BanList} from '../../core/ban-list';
import {
  ChangeDetectorRef,
  Component,
  OnInit
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

import {
  Router,
  RouterLink
} from '@angular/router';

type UserRole =
  | 'super-admin'
  | 'group-admin'
  | 'user';

interface CurrentUser {
  username: string;
  displayName: string;
  role: UserRole;
}

interface ChatUser {
  id: number;
  username: string;
  role: UserRole;
  displayName: string;
}

@Component({
  selector: 'app-users',
  imports: [
    BanList,
    FormsModule,
    RouterLink
  ],
  templateUrl: './users.html',
  styleUrl: './users.css',
})
export class Users implements OnInit {

  currentUser: CurrentUser | null = null;

  users: ChatUser[] = [];

  successMessage = '';
  errorMessage = '';

  private readonly apiUrl =
    'http://localhost:3000/api/users';

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {

    const hasPermission =
      this.loadCurrentUser();

    if (!hasPermission) {
      return;
    }

    this.loadUsers();
  }

  /*
    Check login and permission.
    Only Super Administrator can access
    the User Administration page.
  */
  private loadCurrentUser(): boolean {

    const storedUser =
      localStorage.getItem(
        'currentUser'
      );

    if (!storedUser) {

      this.router.navigate([
        '/login'
      ]);

      return false;
    }

    try {

      this.currentUser =
        JSON.parse(
          storedUser
        ) as CurrentUser;

    } catch {

      localStorage.removeItem(
        'currentUser'
      );

      this.router.navigate([
        '/login'
      ]);

      return false;
    }

    if (
      this.currentUser.role !==
      'super-admin'
    ) {

      this.router.navigate([
        '/dashboard'
      ]);

      return false;
    }

    return true;
  }

  /*
    Get users from the Node.js server.
  */
  private loadUsers(): void {

    this.errorMessage = '';

    this.http
      .get<ChatUser[]>(
        this.apiUrl
      )
      .subscribe({

        next: (users) => {

          this.users = users;

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to load users:',
            error
          );

          this.errorMessage =
            'Unable to load users from the server.';

          this.cdr.markForCheck();
        }

      });
  }

  getRoleLabel(
    role: UserRole
  ): string {

    switch (role) {

      case 'super-admin':
        return 'Super Administrator';

      case 'group-admin':
        return 'Group Administrator';

      default:
        return 'Standard User';
    }
  }

  logout(): void {
    this.http.post('http://localhost:3000/api/logout', {}).subscribe({ error: () => {} });
    localStorage.removeItem('sessionToken');

    localStorage.removeItem(
      'currentUser'
    );

    this.router.navigate([
      '/login'
    ]);
  }
}