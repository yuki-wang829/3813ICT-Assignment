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
  age?: number | null;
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

interface JoinRequest { requestId?: string; reason?: string; username: string; status: 'pending' | 'approved' | 'rejected'; requestedAt: string; reviewedBy?: string; reviewedAt?: string; }

interface ChatGroup {
  themeColor?:string;
  minimumAge?: number;
  admins: string[];
  id: number;
  name: string;
  description: string;
  members: string[];
  joinRequests?: JoinRequest[];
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
  channels: { id: number; name: string; groupId: number }[] = [];
  getChannels(groupId: number) { return this.channels.filter(c => c.groupId === groupId); }



  selectedUsers: Record<number, string> = {};

  successMessage = '';
  errorMessage = '';
  age: number | null = null;
  ageBusy = false;
  ageLimits: Record<number,number> = {};
  pendingGroups = new Set<number>();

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

    this.http.get<{age:number|null}>('http://localhost:3000/api/me').subscribe({next: user => {this.age=user.age;this.cdr.markForCheck();},error: () => {this.errorMessage='Unable to load your age.';this.cdr.markForCheck();}});
    this.loadUsers();
    this.loadGroups();
    this.http.get<typeof this.channels>('http://localhost:3000/api/channels').subscribe({ next: channels => { this.channels = channels; this.cdr.markForCheck(); }, error: () => { this.errorMessage = 'Unable to load channels.'; this.cdr.markForCheck(); } });
  }

  editors:Record<number,{name:string;description:string;themeColor:string}|undefined>={};
  editGroup(group:ChatGroup):void {this.editors[group.id]={name:group.name,description:group.description,themeColor:group.themeColor??'#315da8'};}
  saveDetails(group:ChatGroup):void {
    const draft=this.editors[group.id];if(!draft||!this.isAssignedAdmin(group)||this.pendingGroups.has(group.id))return;
    this.clearMessages();this.pendingGroups.add(group.id);
    this.http.put<ChatGroup>(`${this.groupsApiUrl}/${group.id}/details`,draft).subscribe({next:updated=>{this.groups=this.groups.map(g=>g.id===updated.id?updated:g);delete this.editors[group.id];this.pendingGroups.delete(group.id);this.successMessage='Group details saved. Child channels inherit the group colour.';this.cdr.markForCheck();},error:e=>{this.pendingGroups.delete(group.id);this.errorMessage=e.error?.message||'Unable to save group.';this.cdr.markForCheck();}});
  }

  /** Self-reported age is private; a reduction may remove ineligible memberships. */
  saveAge(): void {
    if (this.ageBusy) return;
    this.ageBusy=true; this.clearMessages();
    this.http.put<{age:number;removedFrom:string[]}>('http://localhost:3000/api/me/age',{age:this.age}).subscribe({
      next: result => {this.ageBusy=false;this.age=result.age;this.successMessage=result.removedFrom.length ? `Age saved. Removed from: ${result.removedFrom.join(', ')}.` : 'Age saved.';this.loadGroups();this.cdr.markForCheck();},
      error: e => {this.ageBusy=false;this.errorMessage=e.error?.message || 'Unable to save age.';this.cdr.markForCheck();}
    });
  }

  /** The server removes under-age members and preserves an eligible administrator. */
  saveMinimumAge(group: ChatGroup): void {
    if (!this.isAssignedAdmin(group) || this.pendingGroups.has(group.id)) return;
    this.pendingGroups.add(group.id);this.clearMessages();
    this.http.put<{removedCount:number}>(`${this.groupsApiUrl}/${group.id}/minimum-age`,{minimumAge:this.ageLimits[group.id] ?? group.minimumAge ?? 0}).subscribe({
      next: result => {this.pendingGroups.delete(group.id);this.successMessage=`Age limit saved. ${result.removedCount} ineligible members removed.`;this.loadGroups();this.cdr.markForCheck();},
      error: e => {this.pendingGroups.delete(group.id);this.errorMessage=e.error?.message || 'Unable to change age limit.';this.cdr.markForCheck();}
    });
  }

  /** Reload persisted decisions when returning to this page or after another user acts. */
  refreshGroups(): void { this.clearMessages(); this.loadGroups(); }

  /** A non-member sees only their own application status. */
  rejectionReasons: Record<string, string> = {};

  myRequest(group: ChatGroup): JoinRequest | undefined {
    return [...(group.joinRequests ?? [])].reverse().find(request => request.username === this.currentUser?.username);
  }

  /** Review only pending applications in a group the current administrator manages. */
  pendingRequests(group: ChatGroup): JoinRequest[] {
    return group.joinRequests?.filter(request => request.status === 'pending') ?? [];
  }

  /** Request membership without adding the user to members or any channels. */
  requestJoin(group: ChatGroup): void {
    if (this.pendingGroups.has(group.id)) return;
    this.clearMessages(); this.pendingGroups.add(group.id);
    this.http.post<JoinRequest>(`${this.groupsApiUrl}/${group.id}/requests`, {}).subscribe({
      next: request => {
        group.joinRequests = [...(group.joinRequests ?? []), request];
        this.pendingGroups.delete(group.id);
        this.successMessage = `Request sent to ${group.name}. An administrator must approve it before you become a member.`;
        this.cdr.markForCheck();
      },
      error: error => { this.pendingGroups.delete(group.id); this.errorMessage = error.error?.message || 'Unable to send request.'; this.cdr.markForCheck(); }
    });
  }

  /** Record an administrator's decision and replace membership with the server response. */
  reviewRequest(group: ChatGroup, username: string, action: 'approve' | 'reject'): void {
    if (!this.canManageMembers(group) || this.pendingGroups.has(group.id)) return;
    this.clearMessages();
    const reason = (this.rejectionReasons[group.id + ':' + username] ?? '').trim();
    if (action === 'reject' && (!reason || reason.length > 500)) { this.errorMessage = 'Enter a rejection reason of 1 to 500 characters.'; return; }
    const requestId = this.pendingRequests(group).find(r => r.username === username)?.requestId;
    this.pendingGroups.add(group.id);
    this.http.put<ChatGroup>(`${this.groupsApiUrl}/${group.id}/requests/${encodeURIComponent(username)}`, { action, ...(requestId ? {requestId} : {}), ...(action === 'reject' ? {reason} : {}) }).subscribe({
      next: updated => {
        this.groups = this.groups.map(g => g.id === updated.id ? updated : g);
        this.pendingGroups.delete(group.id);
        this.successMessage = action === 'approve' ? `${username} is now a member of ${group.name}.` : `Request from ${username} rejected.`;
        this.cdr.markForCheck();
      },
      error: error => { this.pendingGroups.delete(group.id); this.errorMessage = error.error?.message || 'Unable to review request.'; this.cdr.markForCheck(); }
    });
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

  addMember(
    group: ChatGroup
  ): void {

    this.clearMessages();

    if (!this.canManageMembers(group)) {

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

    if (!this.canManageMembers(group)) {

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
    Permission helper functions.
  */

  isSuperAdmin(): boolean {

    return (
      this.currentUser?.role ===
      'super-admin'
    );
  }

  isGroupAdmin(): boolean {
    return this.groups.some(group => group.admins?.includes(this.currentUser?.username ?? ''));
  }

  isStandardUser(): boolean {
    return !this.isSuperAdmin() && !this.isGroupAdmin();
  }

  canManageMembers(group?: ChatGroup): boolean {
    return this.isSuperAdmin() || (group ? this.isAssignedAdmin(group) : this.isGroupAdmin());
  }

  isAssignedAdmin(group: ChatGroup): boolean {
    return !!this.currentUser && !!group.admins?.includes(this.currentUser.username);
  }

  /** Change only this group's assignment; a member's global role is not authority. */
  changeGroupAdmin(group: ChatGroup, username: string, action: 'promote' | 'demote'): void {
    if (!this.isAssignedAdmin(group) || this.pendingGroups.has(group.id)) return;
    this.pendingGroups.add(group.id);
    this.http.put<ChatGroup>(`${this.groupsApiUrl}/${group.id}/admins`, {username, action}).subscribe({
      next: updated => {
        this.groups = this.groups.map(g => g.id === updated.id ? updated : g);
        this.pendingGroups.delete(group.id);
        this.successMessage = 'Group administrator assignment updated.';
        this.errorMessage = '';
        this.cdr.markForCheck();
      },
      error: error => {
        this.pendingGroups.delete(group.id);
        this.errorMessage = error.error?.message || 'Unable to change group administrators.';
        this.cdr.markForCheck();
      }
    });
  }

  getAvailableUsers(
    group: ChatGroup
  ): ChatUser[] {

    return this.users.filter(
      (user) =>
        user.role !== 'user' && !group.members.includes(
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
    this.http.post('http://localhost:3000/api/logout', {}).subscribe({ error: () => {} });
    localStorage.removeItem('sessionToken');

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