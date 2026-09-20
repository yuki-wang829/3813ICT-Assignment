import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Register } from './register';
describe('Self registration', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [Register], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('rejects mismatched confirmation without a request', () => {
    const component = TestBed.createComponent(Register).componentInstance;
    component.user.password = 'password123'; component.confirmation = 'different'; component.register();
    expect(component.error).toContain('do not match');
    TestBed.inject(HttpTestingController).expectNone('http://localhost:3000/api/register');
  });
  it('registers without role and clears password after success', () => {
    const component = TestBed.createComponent(Register).componentInstance;
    component.user = { age:25, username: 'student', displayName: 'Student', email: 'student@example.com', password: 'password123' };
    component.confirmation = 'password123'; component.register();
    const request = TestBed.inject(HttpTestingController).expectOne('http://localhost:3000/api/register');
    expect(request.request.body.role).toBeUndefined();
    request.flush({ role: 'user' }); expect(component.success).toBe(true); expect(component.user.password).toBe('');
  });
  it('displays server duplicate-account feedback', () => {
    const component = TestBed.createComponent(Register).componentInstance;
    component.user.age=25; component.user.password = component.confirmation = 'password123'; component.register();
    TestBed.inject(HttpTestingController).expectOne('http://localhost:3000/api/register').flush({message:'Username or email already exists.'},{status:409,statusText:'Conflict'});
    expect(component.error).toContain('already exists'); expect(component.busy).toBe(false);
  });
  it('requires a whole-number age before submitting', () => {
    const component = TestBed.createComponent(Register).componentInstance;
    component.user.password = component.confirmation = 'password123';
    for (const age of [null,-1,121,18.5]) {
      component.user.age=age; component.register();
      expect(component.error).toContain('whole number');
      TestBed.inject(HttpTestingController).expectNone('http://localhost:3000/api/register');
    }
  });

});
