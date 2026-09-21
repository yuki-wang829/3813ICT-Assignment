import {Component,Input,OnChanges,OnDestroy,inject,signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Subscription} from 'rxjs';
interface Ban {id:string;username:string;displayName:string;bannedAt?:string;reviewedBy?:string;}
@Component({selector:'app-ban-list',imports:[DatePipe],template:`
<section aria-label="Permanently banned accounts">
 <h3>{{groupId ? 'Banned group members' : 'Permanently banned system accounts'}}</h3>
 <p>Permanent bans have no restore action. Only basic identity information is shown.</p>
 <button type="button" class="secondary-button" (click)="load(true)" [disabled]="busy()">Refresh bans</button>
 @if(error()){<p role="alert" class="error-message">{{error()}}</p>}
 @if(busy()){<p role="status">Loading bans…</p>}
 <ul>@for(ban of rows();track ban.id){<li><strong>{{ban.displayName}}</strong> · @{{ban.username}}
 @if(ban.bannedAt){<span> · {{ban.bannedAt | date:'medium'}} · Reviewed by {{ban.reviewedBy}}</span>}</li>}
 @empty { @if(!busy() && !error()){<li>No completed bans to display.</li>} }</ul>
 @if(cursor()){<button type="button" class="secondary-button" (click)="load()" [disabled]="busy()">Load more bans</button>}
</section>`,styles:[`:host{display:block;margin-top:20px}section{padding:20px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface)}p,li{margin:12px 0}ul{padding-left:20px}li{overflow-wrap:anywhere}`]})
export class BanList implements OnChanges,OnDestroy {
 @Input() groupId?:number;
 rows=signal<Ban[]>([]);cursor=signal<string|null>(null);busy=signal(false);error=signal('');
 private http=inject(HttpClient);private request?:Subscription;
 /** Reset when switching scope; cancellation prevents stale results entering a different group. */
 ngOnChanges():void{this.request?.unsubscribe();this.busy.set(false);this.load(true);}
 load(reset=false):void{
  if(this.busy())return;
  if(reset){this.rows.set([]);this.cursor.set(null);}
  this.busy.set(true);this.error.set('');
  const path=this.groupId?`/groups/${this.groupId}/bans`:'/bans/system';
  this.request=this.http.get<{items:Ban[];nextCursor:string|null}>('http://localhost:3000/api'+path,{params:this.cursor()?{before:this.cursor()!}:{}}).subscribe({
   next:result=>{this.rows.update(rows=>[...rows,...result.items]);this.cursor.set(result.nextCursor);this.busy.set(false);},
   error:e=>{if([401,403].includes(e.status)){this.rows.set([]);this.cursor.set(null);}this.error.set(e.error?.message||'Unable to load bans. Refresh to retry.');this.busy.set(false);}
  });
 }
 ngOnDestroy():void{this.request?.unsubscribe();}
}
