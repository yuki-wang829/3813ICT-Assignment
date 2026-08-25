import { Component } from '@angular/core';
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

  errorMessage = '';
  isLoading = false;

  private apiUrl =
    'http://localhost:3000/api/login';

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  login(): void {

    this.errorMessage = '';

    const enteredUsername =
      this.username.trim();

    if (
      !enteredUsername ||
      !this.password
    ) {

      this.errorMessage =
        'Please enter both username and password.';

      return;
    }

    this.isLoading = true;

    const loginData = {
      username: enteredUsername,
      password: this.password
    };

    this.http
      .post<LoginResponse>(
        this.apiUrl,
        loginData
      )
      .subscribe({

        next: (response) => {

          this.isLoading = false;

          localStorage.setItem(
            'currentUser',
            JSON.stringify(response.user)
          );

          this.router.navigate([
            '/dashboard'
          ]);
        },

        error: (error) => {

          this.isLoading = false;

          if (error.status === 401) {

            this.errorMessage =
              'Incorrect username or password.';

          } else {

            this.errorMessage =
              'Unable to connect to the server.';
          }
        }

      });
  }
}