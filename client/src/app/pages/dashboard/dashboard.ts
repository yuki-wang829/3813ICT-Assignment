import { Component, OnInit } from '@angular/core';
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

  constructor(private router: Router) {}

  ngOnInit(): void {
    const storedUser = localStorage.getItem('currentUser');

    if (!storedUser) {
      this.router.navigate(['/login']);
      return;
    }

    try {
      this.currentUser = JSON.parse(storedUser) as CurrentUser;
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
    localStorage.removeItem('currentUser');
    this.router.navigate(['/login']);
  }
}