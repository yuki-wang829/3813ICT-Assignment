import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
@Component({ selector: 'app-register', imports: [FormsModule, RouterLink], templateUrl: './register.html', styleUrl: '../login/login.css' })
export class Register {
  private http = inject(HttpClient); private cdr = inject(ChangeDetectorRef);
  user = { age:null as number | null, username: '', displayName: '', email: '', password: '' };
  confirmation = ''; busy = false; error = ''; success = false;
  /** Submit only profile fields; administrator roles are never a registration choice. */
  register(): void {
    this.error = '';
    if (this.busy) return;
    if (this.user.password !== this.confirmation) { this.error = 'Passwords do not match.'; return; }
    if (!Number.isInteger(this.user.age) || this.user.age! < 0 || this.user.age! > 120) { this.error = 'Enter your age as a whole number from 0 to 120.'; return; }
    this.busy = true;
    this.http.post('http://localhost:3000/api/register', this.user).subscribe({
      next: () => { this.busy = false; this.success = true; this.user.password = ''; this.confirmation = ''; this.cdr.markForCheck(); },
      error: error => { this.busy = false; this.error = error.error?.message || 'Unable to register. Please try again.'; this.cdr.markForCheck(); }
    });
  }
}
