import {Component,inject,signal} from '@angular/core';
import {HttpClient,HttpParams} from '@angular/common/http';
import {FormsModule} from '@angular/forms';
import {DatePipe} from '@angular/common';
import {RouterLink} from '@angular/router';
interface Entry {id:string;type:string;occurredAt:string;actor:string;resource:string;subject?:string;action?:string;requestType?:string;}
interface Page {items:Entry[];types:string[];nextCursor:string|null;}
@Component({selector:'app-audit',imports:[FormsModule,DatePipe,RouterLink],templateUrl:'./audit.html',styleUrl:'./audit.css'})
export class Audit {
 private http=inject(HttpClient);
 rows=signal<Entry[]>([]);types=signal<string[]>([]);busy=signal(false);error=signal('');cursor=signal<string|null>(null);
 filters={type:'',from:'',to:''};private applied={...this.filters};
 constructor(){this.load();}
 load(more=false):void {
  if(this.busy()||(more&&!this.cursor()))return;
  if(!more){this.applied={...this.filters};this.rows.set([]);this.cursor.set(null);}
  this.busy.set(true);this.error.set('');
  let params=new HttpParams();
  for(const [key,value] of Object.entries(this.applied))if(value)params=params.set(key,value);
  if(more)params=params.set('before',this.cursor()!);
  this.http.get<Page>('http://localhost:3000/api/audit',{params}).subscribe({
   next:page=>{this.rows.update(rows=>more?[...rows,...page.items.filter(item=>!rows.some(row=>row.id===item.id))]:page.items);this.types.set(page.types);this.cursor.set(page.nextCursor);this.busy.set(false);},
   error:e=>{this.error.set(e.error?.message||'Unable to load audit records. Retry using Apply filters.');this.busy.set(false);}
  });
 }
}
