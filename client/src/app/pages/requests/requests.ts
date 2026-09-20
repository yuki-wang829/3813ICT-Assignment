import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { SessionUser } from '../../core/auth';

type RequestType = 'group-create' | 'group-delete' | 'channel-create' | 'group-ban' | 'system-ban';
interface Group { id:number; name:string; members:string[]; admins:string[]; }
export interface WorkflowRequest {
  id:string; type:RequestType; requester:string; groupName?:string;
  details:{name:string;description?:string;reason?:string;minimumAge?:number;themeColor?:string};
  status:'pending'|'processing'|'approved'|'rejected'; requestedAt:string;
  reason?:string; reviewedAt?:string; reviewedBy?:string;
}
interface Page {items:WorkflowRequest[]; nextCursor:string|null;}

@Component({selector:'app-requests',imports:[FormsModule,RouterLink,DatePipe],templateUrl:'./requests.html',styleUrl:'./requests.css'})
export class Requests {
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private api = 'http://localhost:3000/api';
  user = signal<SessionUser|null>(null);
  groups = signal<Group[]>([]);
  mine = signal<WorkflowRequest[]>([]);
  review = signal<WorkflowRequest[]>([]);
  cursors = signal<{mine:string|null;review:string|null}>({mine:null,review:null});
  loading = signal(false);
  busy = signal(false);
  error = signal('');
  success = signal('');
  reasons:Record<string,string> = {};
  form = {type:'group-create' as RequestType,groupId:0,name:'',description:'',minimumAge:0,themeColor:'#315da8',reason:'',target:''};

  constructor() {
    const type = this.route.snapshot.queryParamMap.get('type');
    if (['group-create','group-delete','channel-create','group-ban','system-ban'].includes(type ?? '')) this.form.type = type as RequestType;
    this.form.groupId = Number(this.route.snapshot.queryParamMap.get('groupId')) || 0;
    this.refresh();
  }

  /** Load identity and both independent paginated lists without losing local form input. */
  refresh(): void {
    if (this.loading() || this.busy()) return;
    this.loading.set(true); this.error.set('');
    forkJoin({user:this.http.get<SessionUser>(`${this.api}/me`),groups:this.http.get<Group[]>(`${this.api}/groups`),
      mine:this.http.get<Page>(`${this.api}/requests?scope=mine`),review:this.http.get<Page>(`${this.api}/requests?scope=review`)}).subscribe({
      next:r => {if (r.user.role === 'super-admin' && !['channel-create','group-ban'].includes(this.form.type)) this.form.type='channel-create';this.user.set(r.user);this.groups.set(r.groups);this.mine.set(r.mine.items);this.review.set(r.review.items);
        this.cursors.set({mine:r.mine.nextCursor,review:r.review.nextCursor});this.loading.set(false);},
      error:e => {this.error.set(e.error?.message || 'Unable to load requests. Please retry.');this.loading.set(false);}
    });
  }

  eligibleGroups(): Group[] {
    const username = this.user()?.username ?? '';
    return this.groups().filter(g => (this.form.type === 'group-delete' ? g.admins : g.members).includes(username));
  }

  /** Send only proposed details; requester and outcome are always server-controlled. */
  submit(): void {
    if (this.busy() || this.loading()) return;
    this.busy.set(true);this.error.set('');this.success.set('');
    this.http.post<WorkflowRequest>(`${this.api}/requests`,this.form).subscribe({
      next:() => {this.busy.set(false);this.form.name='';this.form.description='';this.form.reason='';
        this.success.set('Request submitted. Nothing changes until it is approved.');this.refresh();},
      error:e => {this.busy.set(false);this.error.set(e.error?.message || 'Unable to submit. Your details have been kept.');}
    });
  }

  /** A rejected decision keeps the draft reason so the reviewer can correct and retry it. */
  decide(row:WorkflowRequest, action:'approve'|'reject'):void {
    if (this.busy() || this.loading()) return;
    const reason = (this.reasons[row.id] ?? '').trim();
    if (action === 'reject' && !reason) {this.error.set('Enter a rejection reason first.');return;}
    this.busy.set(true);this.error.set('');this.success.set('');
    this.http.put<WorkflowRequest>(`${this.api}/requests/${row.id}`,{action,reason}).subscribe({
      next:() => {this.busy.set(false);delete this.reasons[row.id];this.success.set(`Request ${action === 'approve' ? 'approved' : 'rejected'}.`);this.refresh();},
      error:e => {this.busy.set(false);this.error.set(e.error?.message || 'Unable to apply the decision. Refresh and retry.');}
    });
  }

  loadMore(scope:'mine'|'review'):void {
    const before = this.cursors()[scope];
    if (!before || this.loading() || this.busy()) return;
    this.loading.set(true);
    this.http.get<Page>(`${this.api}/requests?scope=${scope}&before=${before}`).subscribe({
      next:page => {const list = scope === 'mine' ? this.mine : this.review;
        list.update(rows => [...rows,...page.items.filter(item => !rows.some(r => r.id === item.id))]);
        this.cursors.update(c => ({...c,[scope]:page.nextCursor}));this.loading.set(false);},
      error:e => {this.loading.set(false);this.error.set(e.error?.message || 'Unable to load older requests.');}
    });
  }

  label(type:RequestType):string {
    return {'group-create':'Create group','group-delete':'Delete group','channel-create':'Create channel','group-ban':'Report for group ban','system-ban':'Report for system ban'}[type];
  }
}
