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

interface ChatGroup {
  id: number;
  name: string;
  description: string;
  members: string[];
}

@Component({
  selector: 'app-groups',
  imports: [
    FormsModule,
    RouterLink
  ],
  templateUrl: './groups.html',
  styleUrl: './groups.css',
})
export class Groups implements OnInit {

  currentUser: CurrentUser | null = null;

  users: ChatUser[] = [];
  groups: ChatGroup[] = [];

  newGroup = {
    name: '',
    description: '',
  };

  selectedUsers: Record<number, string> = {};

  successMessage = '';
  errorMessage = '';

  private readonly usersApiUrl =
    'http://localhost:3000/api/users';

  private readonly groupsApiUrl =
    'http://localhost:3000/api/groups';

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {

    const loggedIn =
      this.loadCurrentUser();

    if (!loggedIn) {
      return;
    }

    this.loadUsers();
    this.loadGroups();
  }

  /*
    Check whether a user is logged in.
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

      return true;

    } catch {

      localStorage.removeItem(
        'currentUser'
      );

      this.router.navigate([
        '/login'
      ]);

      return false;
    }
  }

  /*
    Load users from the server.
  */
  private loadUsers(): void {

    this.http
      .get<ChatUser[]>(
        this.usersApiUrl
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
    Load groups from the server.
  */
  private loadGroups(): void {

    this.http
      .get<ChatGroup[]>(
        this.groupsApiUrl
      )
      .subscribe({

        next: (groups) => {

          this.groups = groups;

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to load groups:',
            error
          );

          this.errorMessage =
            'Unable to load groups from the server.';

          this.cdr.markForCheck();
        }

      });
  }

  /*
    Only Super Administrator can
    create a new group.
  */
  addGroup(): void {

    this.clearMessages();

    if (!this.isSuperAdmin()) {

      this.errorMessage =
        'Only the Super Administrator can create groups.';

      return;
    }

    const name =
      this.newGroup.name.trim();

    const description =
      this.newGroup.description.trim();

    if (!name || !description) {

      this.errorMessage =
        'Please enter a group name and description.';

      return;
    }

    const groupExists =
      this.groups.some(
        (group) =>
          group.name.toLowerCase() ===
          name.toLowerCase()
      );

    if (groupExists) {

      this.errorMessage =
        'A group with this name already exists.';

      return;
    }

    const newGroupData = {
      name,
      description
    };

    this.http
      .post<ChatGroup>(
        this.groupsApiUrl,
        newGroupData
      )
      .subscribe({

        next: (createdGroup) => {

          this.groups = [
            ...this.groups,
            createdGroup
          ];

          this.newGroup = {
            name: '',
            description: '',
          };

          this.successMessage =
            'Group created successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to create group:',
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
              'Unable to create group.';
          }

          this.cdr.markForCheck();
        }

      });
  }

  /*
    Super Admin and Group Admin
    can add members.
  */
  addMember(
    group: ChatGroup
  ): void {

    this.clearMessages();

    if (!this.canManageMembers()) {

      this.errorMessage =
        'You do not have permission to manage group members.';

      return;
    }

    const username =
      this.selectedUsers[
        group.id
      ];

    if (!username) {

      this.errorMessage =
        'Please select a user to add.';

      return;
    }

    if (
      group.members.includes(
        username
      )
    ) {

      this.errorMessage =
        'This user is already a member of the group.';

      return;
    }

    const memberData = {
      username,
      action: 'add'
    };

    this.http
      .put<ChatGroup>(
        `${this.groupsApiUrl}/${group.id}/members`,
        memberData
      )
      .subscribe({

        next: (updatedGroup) => {

          this.groups =
            this.groups.map(
              (item) =>
                item.id ===
                updatedGroup.id
                  ? updatedGroup
                  : item
            );

          this.selectedUsers[
            group.id
          ] = '';

          this.successMessage =
            'User added to the group successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to add group member:',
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
              'Unable to add the user to the group.';
          }

          this.cdr.markForCheck();
        }

      });
  }

  /*
    Super Admin and Group Admin
    can remove members.
  */
  removeMember(
    group: ChatGroup,
    username: string
  ): void {

    this.clearMessages();

    if (!this.canManageMembers()) {

      this.errorMessage =
        'You do not have permission to manage group members.';

      return;
    }

    const memberData = {
      username,
      action: 'remove'
    };

    this.http
      .put<ChatGroup>(
        `${this.groupsApiUrl}/${group.id}/members`,
        memberData
      )
      .subscribe({

        next: (updatedGroup) => {

          this.groups =
            this.groups.map(
              (item) =>
                item.id ===
                updatedGroup.id
                  ? updatedGroup
                  : item
            );

          this.successMessage =
            'User removed from the group successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to remove group member:',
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
              'Unable to remove the user from the group.';
          }

          this.cdr.markForCheck();
        }

      });
  }

  /*
    Only Super Administrator
    can delete groups.
  */
  deleteGroup(
    group: ChatGroup
  ): void {

    this.clearMessages();

    if (!this.isSuperAdmin()) {

      this.errorMessage =
        'Only the Super Administrator can delete groups.';

      return;
    }

    if (
      group.name ===
      'General Community'
    ) {

      this.errorMessage =
        'The General Community group cannot be deleted.';

      return;
    }

    const confirmed =
      window.confirm(
        `Are you sure you want to delete the group "${group.name}"?`
      );

    if (!confirmed) {
      return;
    }

    this.http
      .delete(
        `${this.groupsApiUrl}/${group.id}`
      )
      .subscribe({

        next: () => {

          this.groups =
            this.groups.filter(
              (item) =>
                item.id !== group.id
            );

          delete this.selectedUsers[
            group.id
          ];

          this.successMessage =
            'Group deleted successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to delete group:',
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
              'Unable to delete group.';
          }

          this.cdr.markForCheck();
        }

      });
  }

  /*
    Permission helper functions.
  */

  isSuperAdmin(): boolean {

    return (
      this.currentUser?.role ===
      'super-admin'
    );
  }

  isGroupAdmin(): boolean {

    return (
      this.currentUser?.role ===
      'group-admin'
    );
  }

  isStandardUser(): boolean {

    return (
      this.currentUser?.role ===
      'user'
    );
  }

  canManageMembers(): boolean {

    return (
      this.isSuperAdmin() ||
      this.isGroupAdmin()
    );
  }

  getAvailableUsers(
    group: ChatGroup
  ): ChatUser[] {

    return this.users.filter(
      (user) =>
        !group.members.includes(
          user.username
        )
    );
  }

  getDisplayName(
    username: string
  ): string {

    const user =
      this.users.find(
        (item) =>
          item.username === username
      );

    return (
      user?.displayName ??
      username
    );
  }

  getUserRole(
    username: string
  ): string {

    const user =
      this.users.find(
        (item) =>
          item.username === username
      );

    if (!user) {
      return 'Unknown role';
    }

    return this.getRoleLabel(
      user.role
    );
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

    localStorage.removeItem(
      'currentUser'
    );

    this.router.navigate([
      '/login'
    ]);
  }

  private clearMessages(): void {

    this.successMessage = '';
    this.errorMessage = '';
  }
}