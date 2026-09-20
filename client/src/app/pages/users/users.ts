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
  email: string;
  role: UserRole;
  displayName: string;
}

@Component({
  selector: 'app-users',
  imports: [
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

  /*
    Create a new user.
    Only Super Administrator can do this.
  */
  /** Update an existing account; account creation belongs to registration. */
  changeRole(user: ChatUser, role: string): void {
    this.http.put<ChatUser>(`${this.apiUrl}/${user.id}/role`, { role }).subscribe({
      next: updated => { this.users = this.users.map(u => u.id === updated.id ? updated : u); this.successMessage = 'Role updated.'; this.errorMessage = ''; this.cdr.markForCheck(); },
      error: error => { this.errorMessage = error.error?.message || 'Unable to update role.'; this.cdr.markForCheck(); }
    });
  }

  deleteUser(
    user: ChatUser
  ): void {

    this.successMessage = '';
    this.errorMessage = '';

    if (
      this.currentUser?.role !==
      'super-admin'
    ) {

      this.errorMessage =
        'You do not have permission to delete users.';

      return;
    }

    if (
      user.role === 'super-admin'
    ) {

      this.errorMessage =
        'The primary Super Administrator cannot be deleted.';

      return;
    }

    const confirmed =
      window.confirm(
        `Are you sure you want to delete ${user.displayName}?`
      );

    if (!confirmed) {
      return;
    }

    this.http
      .delete(
        `${this.apiUrl}/${user.id}`
      )
      .subscribe({

        next: () => {

          this.users =
            this.users.filter(
              (item) =>
                item.id !== user.id
            );

          this.successMessage =
            'User deleted successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to delete user:',
            error
          );

          if (
            error.error &&
            error.error.message
          ) {

            this.errorMessage =
              error.error.message;

          } else {

            this.errorMessage =
              'Unable to delete user.';
          }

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