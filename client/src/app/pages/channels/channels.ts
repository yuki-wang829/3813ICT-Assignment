import {
  ChangeDetectorRef,
  Component,
  OnInit
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

import {
  ActivatedRoute,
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
  admins: string[];
  id: number;
  name: string;
  description: string;
  members: string[];
}

interface ChatChannel {
  id: number;
  name: string;
  description: string;
  groupId: number;
  members: string[];
}

@Component({
  selector: 'app-channels',
  imports: [
    FormsModule,
    RouterLink
  ],
  templateUrl: './channels.html',
  styleUrl: './channels.css',
})
export class Channels implements OnInit {

  currentUser: CurrentUser | null = null;

  users: ChatUser[] = [];
  groups: ChatGroup[] = [];
  channels: ChatChannel[] = [];

  newChannel = {
    name: '',
    description: '',
    groupId: 0,
  };

  selectedUsers:
    Record<number, string> = {};

  successMessage = '';
  errorMessage = '';

  private readonly usersApiUrl =
    'http://localhost:3000/api/users';

  private readonly groupsApiUrl =
    'http://localhost:3000/api/groups';

  private readonly channelsApiUrl =
    'http://localhost:3000/api/channels';

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.newChannel.groupId = Number(this.route.snapshot.queryParamMap.get('groupId')) || 0;

    const loggedIn =
      this.loadCurrentUser();

    if (!loggedIn) {
      return;
    }

    this.loadUsers();
    this.loadGroups();
    this.loadChannels();
  }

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

  private loadGroups(): void {

    this.http
      .get<ChatGroup[]>(
        this.groupsApiUrl
      )
      .subscribe({

        next: (groups) => {

          this.groups = groups;

          if (
            this.groups.length > 0 &&
            this.newChannel.groupId === 0
          ) {

            this.newChannel.groupId =
              this.groups[0].id;
          }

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

  private loadChannels(): void {

    this.http
      .get<ChatChannel[]>(
        this.channelsApiUrl
      )
      .subscribe({

        next: (channels) => {

          this.channels =
            channels.map(
              (channel) => ({
                ...channel,
                members:
                  channel.members ?? []
              })
            );

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to load channels:',
            error
          );

          this.errorMessage =
            'Unable to load channels from the server.';

          this.cdr.markForCheck();
        }

      });
  }

  addChannel(): void {

    this.clearMessages();

    if (!this.canManageChannels(Number(this.newChannel.groupId))) {

      this.errorMessage =
        'You do not have permission to create channels.';

      return;
    }

    const name =
      this.normaliseChannelName(
        this.newChannel.name
      );

    const description =
      this.newChannel.description.trim();

    const groupId =
      Number(
        this.newChannel.groupId
      );

    if (
      !name ||
      !description ||
      !groupId
    ) {

      this.errorMessage =
        'Please enter a channel name, description and group.';

      return;
    }

    const groupExists =
      this.groups.some(
        (group) =>
          group.id === groupId
      );

    if (!groupExists) {

      this.errorMessage =
        'The selected group is not available.';

      return;
    }

    const duplicateChannel =
      this.channels.some(
        (channel) =>
          channel.groupId === groupId &&
          channel.name.toLowerCase() ===
            name.toLowerCase()
      );

    if (duplicateChannel) {

      this.errorMessage =
        'A channel with this name already exists in the selected group.';

      return;
    }

    const newChannelData = {
      name,
      description,
      groupId
    };

    this.http
      .post<ChatChannel>(
        this.channelsApiUrl,
        newChannelData
      )
      .subscribe({

        next: (createdChannel) => {

          const channelWithMembers:
            ChatChannel = {

            ...createdChannel,

            members:
              createdChannel.members ?? []
          };

          this.channels = [
            ...this.channels,
            channelWithMembers
          ];

          this.newChannel = {
            name: '',
            description: '',
            groupId:
              groupId,
          };

          this.successMessage =
            `Channel created in ${this.getGroupName(createdChannel.groupId)}. View it from Groups as well.`;

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to create channel:',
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
              'Unable to create channel.';
          }

          this.cdr.markForCheck();
        }

      });
  }

  addMember(
    channel: ChatChannel
  ): void {

    this.clearMessages();

    if (!this.canManageChannels(channel.groupId)) {

      this.errorMessage =
        'You do not have permission to manage channel members.';

      return;
    }

    const username =
      this.selectedUsers[
        channel.id
      ];

    if (!username) {

      this.errorMessage =
        'Please select a user to add.';

      return;
    }

    if (
      channel.members.includes(
        username
      )
    ) {

      this.errorMessage =
        'This user is already a member of the channel.';

      return;
    }

    const group =
      this.groups.find(
        (item) =>
          item.id === channel.groupId
      );

    if (
      !group ||
      !group.members.includes(
        username
      )
    ) {

      this.errorMessage =
        'The user must be a member of the group before joining this channel.';

      return;
    }

    const memberData = {
      username,
      action: 'add'
    };

    this.http
      .put<ChatChannel>(
        `${this.channelsApiUrl}/${channel.id}/members`,
        memberData
      )
      .subscribe({

        next: (updatedChannel) => {

          this.channels =
            this.channels.map(
              (item) =>
                item.id ===
                updatedChannel.id
                  ? {
                      ...updatedChannel,
                      members:
                        updatedChannel.members ?? []
                    }
                  : item
            );

          this.selectedUsers[
            channel.id
          ] = '';

          this.successMessage =
            'User added to the channel successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to add channel member:',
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
              'Unable to add the user to the channel.';
          }

          this.cdr.markForCheck();
        }

      });
  }

  removeMember(
    channel: ChatChannel,
    username: string
  ): void {

    this.clearMessages();

    if (!this.canManageChannels(channel.groupId)) {

      this.errorMessage =
        'You do not have permission to manage channel members.';

      return;
    }

    const memberData = {
      username,
      action: 'remove'
    };

    this.http
      .put<ChatChannel>(
        `${this.channelsApiUrl}/${channel.id}/members`,
        memberData
      )
      .subscribe({

        next: (updatedChannel) => {

          this.channels =
            this.channels.map(
              (item) =>
                item.id ===
                updatedChannel.id
                  ? {
                      ...updatedChannel,
                      members:
                        updatedChannel.members ?? []
                    }
                  : item
            );

          this.successMessage =
            'User removed from the channel successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to remove channel member:',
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
              'Unable to remove the user from the channel.';
          }

          this.cdr.markForCheck();
        }

      });
  }

  deleteChannel(
    channel: ChatChannel
  ): void {

    this.clearMessages();

    if (!this.canManageChannels(channel.groupId)) {

      this.errorMessage =
        'You do not have permission to delete channels.';

      return;
    }

    if (
      channel.name === 'general' &&
      channel.groupId === 1
    ) {

      this.errorMessage =
        'The main General Community channel cannot be deleted.';

      return;
    }

    const confirmed =
      window.confirm(
        `Are you sure you want to delete the channel "#${channel.name}"?`
      );

    if (!confirmed) {
      return;
    }

    this.http
      .delete(
        `${this.channelsApiUrl}/${channel.id}`
      )
      .subscribe({

        next: () => {

          this.channels =
            this.channels.filter(
              (item) =>
                item.id !== channel.id
            );

          delete this.selectedUsers[
            channel.id
          ];

          this.successMessage =
            'Channel deleted successfully.';

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error(
            'Unable to delete channel:',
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
              'Unable to delete channel.';
          }

          this.cdr.markForCheck();
        }

      });
  }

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

  canManageChannels(groupId?: number): boolean {
    return this.isSuperAdmin() || (groupId === undefined ? this.isGroupAdmin() :
      !!this.groups.find(g => g.id === groupId)?.admins?.includes(this.currentUser?.username ?? ''));
  }

  getAvailableUsers(
    channel: ChatChannel
  ): ChatUser[] {

    const group =
      this.groups.find(
        (item) =>
          item.id === channel.groupId
      );

    if (!group) {
      return [];
    }

    return this.users.filter(
      (user) =>
        group.members.includes(
          user.username
        ) &&
        !channel.members.includes(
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

  getGroupName(
    groupId: number
  ): string {

    const group =
      this.groups.find(
        (item) =>
          item.id === groupId
      );

    return (
      group?.name ??
      'Unknown group'
    );
  }

  getGroupMemberCount(
    groupId: number
  ): number {

    const group =
      this.groups.find(
        (item) =>
          item.id === groupId
      );

    return (
      group?.members.length ??
      0
    );
  }

  getChannelsForGroup(
    groupId: number
  ): ChatChannel[] {

    return this.channels.filter(
      (channel) =>
        channel.groupId === groupId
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

  private normaliseChannelName(
    value: string
  ): string {

    return value
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }

  private clearMessages(): void {

    this.successMessage = '';
    this.errorMessage = '';
  }
}