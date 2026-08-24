import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

interface LoginResponse {
  success: boolean;
  user: {
    id: number;
    username: string;
    displayName: string;
    email: string;
    role: string;
  };
}

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login {

  username = '';
  password = '';
  rememberMe = false;

  errorMessage = signal('');
  isLoading = signal(false);

  private apiUrl = 'http://localhost:3000/api/login';

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  login(): void {

    this.errorMessage.set('');

    const enteredUsername = this.username.trim();

    if (!enteredUsername || !this.password) {
      this.errorMessage.set(
        'Please enter both username and password.'
      );
      return;
    }

    this.isLoading.set(true);

    const loginData = {
      username: enteredUsername,
      password: this.password
    };

    this.http.post<LoginResponse>(
      this.apiUrl,
      loginData
    ).subscribe({

      next: (response) => {

        this.isLoading.set(false);

        localStorage.setItem(
          'currentUser',
          JSON.stringify(response.user)
        );

        if (this.rememberMe) {
          localStorage.setItem(
            'rememberedUsername',
            response.user.username
          );
        } else {
          localStorage.removeItem(
            'rememberedUsername'
          );
        }

        this.router.navigate(['/dashboard']);
      },

      error: (error) => {

        this.isLoading.set(false);

        if (error.status === 401) {
          this.errorMessage.set(
            'Incorrect username or password.'
          );
        } else {
          this.errorMessage.set(
            'Unable to connect to the server.'
          );
        }
      }

    });
  }
}