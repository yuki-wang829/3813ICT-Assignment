import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController,provideHttpClientTesting} from '@angular/common/http/testing';
import {provideRouter} from '@angular/router';
import {Profile} from './profile';
const api='http://localhost:3000/api';
const user={id:3,username:'member',displayName:'Member',email:'member@example.com',role:'user',age:25};
describe('Private profile',()=>{
 let page:Profile;let http:HttpTestingController;
 beforeEach(()=>{localStorage.clear();TestBed.configureTestingModule({imports:[Profile],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});page=TestBed.createComponent(Profile).componentInstance;http=TestBed.inject(HttpTestingController);http.expectOne(api+'/me').flush(user);});
 afterEach(()=>{http.verify();localStorage.clear();});
 it('blocks password mismatch and sends only editable fields and confirmation credential',()=>{
  page.form.newPassword='Password123';page.save();http.expectNone(api+'/me/profile');
  page.form.confirmPassword='Password123';page.form.currentPassword='OldPassword';page.save();page.save();
  const req=http.expectOne(api+'/me/profile');expect(req.request.body.email).toBeUndefined();expect(req.request.body.role).toBeUndefined();
  req.flush({...user,username:'renamed'});expect(page.form.currentPassword).toBe('');expect(page.form.newPassword).toBe('');expect(JSON.parse(localStorage.getItem('currentUser')!).username).toBe('renamed');
 });
 it('shows server rejection without changing the saved identity',()=>{
  page.form.username='unavailable';page.save();http.expectOne(api+'/me/profile').flush({message:'That username is unavailable.'},{status:409,statusText:'Conflict'});
  expect(page.user()?.username).toBe('member');expect(page.error()).toContain('unavailable');expect(page.busy()).toBe(false);
 });
});
