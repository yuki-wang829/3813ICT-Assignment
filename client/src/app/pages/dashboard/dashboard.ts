import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

interface CurrentUser {
  username: string;
  displayName: string;
  role: 'super-admin' | 'group-admin' | 'user';
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  currentUser: CurrentUser | null = null;

  totals: { users: number | string; groups: number | string; channels: number | string } = { users: '…', groups: '…', channels: '…' };
  error = '';
  constructor(private router: Router, private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const storedUser = localStorage.getItem('currentUser');

    if (!storedUser) {
      this.router.navigate(['/login']);
      return;
    }

    try {
      this.currentUser = JSON.parse(storedUser) as CurrentUser;
      forkJoin({users: this.http.get<unknown[]>('http://localhost:3000/api/users'), groups: this.http.get<unknown[]>('http://localhost:3000/api/groups'), channels: this.http.get<unknown[]>('http://localhost:3000/api/channels')}).subscribe({
        next: data => { this.totals = {users:data.users.length, groups:data.groups.length, channels:data.channels.length}; this.cdr.markForCheck(); },
        error: () => { this.error = 'Unable to load current statistics.'; this.cdr.markForCheck(); }
      });
    } catch {
      localStorage.removeItem('currentUser');
      this.router.navigate(['/login']);
    }
  }

  get roleLabel(): string {
    if (!this.currentUser) {
      return '';
    }

    switch (this.currentUser.role) {
      case 'super-admin':
        return 'Super Administrator';

      case 'group-admin':
        return 'Group Administrator';

      default:
        return 'Standard User';
    }
  }

  logout(): void {
    this.http.post('http://localhost:3000/api/logout', {}).subscribe({error: () => {}});
    localStorage.removeItem('sessionToken');
    localStorage.removeItem('currentUser');
    this.router.navigate(['/login']);
  }
}