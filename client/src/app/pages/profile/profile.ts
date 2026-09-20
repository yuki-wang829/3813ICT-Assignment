import {MediaImage,imageFile} from '../../core/media-image';
import {Component,inject,signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {SessionUser} from '../../core/auth';
@Component({selector:'app-profile',imports:[FormsModule,RouterLink,MediaImage],templateUrl:'./profile.html',styleUrl:'./profile.css'})
export class Profile {
 private http=inject(HttpClient);private api='http://localhost:3000/api';
 user=signal<SessionUser|null>(null);busy=signal(false);error=signal('');success=signal('');
 form={username:'',displayName:'',currentPassword:'',newPassword:'',confirmPassword:''};age:number|null=null;
 constructor(){this.load();}
 load():void{this.busy.set(true);this.error.set('');this.http.get<SessionUser>(this.api+'/me').subscribe({next:user=>{this.setUser(user);this.busy.set(false);},error:e=>{this.error.set(e.error?.message||'Unable to load your profile.');this.busy.set(false);}});}
 private setUser(user:SessionUser):void{this.user.set(user);this.form.username=user.pendingUsername||user.username;this.form.displayName=user.displayName;this.age=user.age??null;localStorage.setItem('currentUser',JSON.stringify(user));}
 uploadAvatar(event:Event):void {
  if(this.busy())return;
  let file;try{file=imageFile(event);}catch(e){this.error.set((e as Error).message);return;}if(!file)return;
  this.busy.set(true);this.error.set('');this.success.set('');
  this.http.post<{id:string}>(this.api+'/media/avatar',file,{headers:{'Content-Type':file.type}}).subscribe({next:result=>{const user={...this.user()!,avatarId:result.id};this.user.set(user);localStorage.setItem('currentUser',JSON.stringify(user));this.busy.set(false);this.success.set('Avatar updated.');},error:e=>{this.busy.set(false);this.error.set(e.error?.message||'Unable to upload avatar.');}});
 }
 save():void{
  if(this.busy())return;this.error.set('');this.success.set('');
  if(this.form.newPassword!==this.form.confirmPassword){this.error.set('New passwords do not match.');return;}
  this.busy.set(true);const {confirmPassword,...body}=this.form;
  this.http.put<SessionUser>(this.api+'/me/profile',body).subscribe({next:user=>{this.setUser(user);this.form.currentPassword='';this.form.newPassword='';this.form.confirmPassword='';this.busy.set(false);this.success.set('Profile saved. Username or password changes sign out your other sessions.');},error:e=>{this.busy.set(false);this.error.set(e.error?.message||'Unable to save. Check your profile before retrying.');}});
 }
 saveAge():void{
  if(this.busy())return;this.error.set('');this.success.set('');this.busy.set(true);
  this.http.put<{age:number;removedFrom:string[]}>(this.api+'/me/age',{age:this.age}).subscribe({next:result=>{this.setUser({...this.user()!,age:result.age});this.busy.set(false);this.success.set(result.removedFrom.length?'Age saved. Removed from: '+result.removedFrom.join(', '):'Age saved.');},error:e=>{this.busy.set(false);this.error.set(e.error?.message||'Unable to save age.');}});
 }
}
