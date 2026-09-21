import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Groups } from './groups';

describe('Groups', () => {
  let component: Groups;
  let fixture: ComponentFixture<Groups>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
      imports: [Groups],
    }).compileComponents();

    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(Groups);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

// HTTP contract tests verify that sending a request never grants membership locally.
describe('Group membership approval', () => {
  let component: Groups;
  let http: HttpTestingController;
  const group = () => ({ id: 91, admins: ['yuxin'], name: 'Review group', description: 'test', members: ['yuxin'], joinRequests: [] as {username: string; status: 'pending' | 'approved' | 'rejected'; requestedAt: string}[] });
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Groups], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    component = TestBed.createComponent(Groups).componentInstance;
    component.currentUser = { username: 'applicant', displayName: 'Applicant', role: 'user' };
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('sends a self request, prevents double-clicks, and keeps membership unchanged', () => {
    const item = group(); component.requestJoin(item); component.requestJoin(item);
    const req = http.expectOne('http://localhost:3000/api/groups/91/requests');
    expect(req.request.body).toEqual({});
    req.flush({username:'applicant', status:'pending', requestedAt:'2026-09-09T00:00:00Z'});
    expect(item.members).not.toContain('applicant'); expect(component.myRequest(item)?.status).toBe('pending');
    expect(component.pendingGroups.size).toBe(0);
  });
  it('ordinary users cannot send administrator decisions', () => {
    component.reviewRequest(group(), 'applicant', 'approve');
    http.expectNone('http://localhost:3000/api/groups/91/requests/applicant');
  });
  it('unassigned Super Admin and self-review never send a membership decision', () => {
    component.currentUser = {username:'yuxin',displayName:'Admin',role:'super-admin'};
    const item = {...group(),admins:['someone_else']};
    expect(component.canManageMembers(item)).toBe(false);
    component.reviewRequest(item,'applicant','approve');
    component.reviewRequest(group(),'yuxin','approve');
    http.expectNone(request => request.method === 'PUT');
  });
  it('approval replaces group membership with the server result', () => {
    component.currentUser = {username:'yuxin', displayName:'Admin', role:'super-admin'};
    const item = group(); component.groups = [item];
    component.reviewRequest(item, 'applicant', 'approve');
    const req = http.expectOne('http://localhost:3000/api/groups/91/requests/applicant');
    expect(req.request.body).toEqual({action:'approve'});
    req.flush({...item,members:['yuxin','applicant']});
    expect(component.groups[0].members).toContain('applicant'); expect(component.pendingGroups.size).toBe(0);
  });
  it('shows a stale-decision error and re-enables controls', () => {
    component.currentUser = {username:'yuxin', displayName:'Admin', role:'super-admin'};
    component.rejectionReasons['91:applicant'] = 'Please review our guidelines.';
    component.reviewRequest(group(), 'applicant', 'reject');
    http.expectOne('http://localhost:3000/api/groups/91/requests/applicant').flush({message:'Already reviewed. Refresh the list.'},{status:409,statusText:'Conflict'});
    expect(component.errorMessage).toContain('Refresh'); expect(component.pendingGroups.size).toBe(0);
  });
  it('uses group assignments instead of the legacy account role', () => {
    const item = {...group(), members:['yuxin','applicant'], admins:['applicant']};
    expect(component.canManageMembers(item)).toBe(true);
    expect(component.canManageMembers({...item, admins:['yuxin']})).toBe(false);
    component.groups = [item];
    component.changeGroupAdmin(item, 'yuxin', 'promote');
    const request = http.expectOne('http://localhost:3000/api/groups/91/admins');
    expect(request.request.body).toEqual({username:'yuxin', action:'promote'});
    request.flush({...item, admins:['applicant','yuxin']});
    expect(component.groups[0].admins).toEqual(['applicant','yuxin']);
  });
  it('restores administrator controls after a rejected change', () => {
    const item = {...group(), admins:['applicant']};
    component.changeGroupAdmin(item, 'applicant', 'demote');
    http.expectOne('http://localhost:3000/api/groups/91/admins').flush({message:'Promote a replacement first.'},{status:409,statusText:'Conflict'});
    expect(component.pendingGroups.size).toBe(0);
    expect(component.errorMessage).toContain('replacement');
  });

  it('requires a rejection reason before submitting and preserves the latest request view', () => {
    component.currentUser = {username:'yuxin',displayName:'Admin',role:'super-admin'};
    component.reviewRequest(group(),'applicant','reject');
    http.expectNone('http://localhost:3000/api/groups/91/requests/applicant');
    expect(component.errorMessage).toContain('reason');
    const item = {...group(),joinRequests:[
      {username:'yuxin',status:'rejected' as const,requestedAt:'old'},
      {username:'yuxin',status:'pending' as const,requestedAt:'new'}
    ]};
    expect(component.myRequest(item)?.status).toBe('pending');
  });

  it('edits group details through the assigned administrator endpoint and retains draft on conflict',()=>{
    const item={...group(),admins:['applicant']};component.groups=[item];component.editGroup(item);
    component.editors[item.id]!.name='Renamed';component.saveDetails(item);component.saveDetails(item);
    const request=http.expectOne('http://localhost:3000/api/groups/91/details');expect(request.request.body.name).toBe('Renamed');
    request.flush({message:'Name already used'},{status:409,statusText:'Conflict'});
    expect(component.editors[item.id]!.name).toBe('Renamed');expect(component.pendingGroups.size).toBe(0);
    component.saveDetails(item);http.expectOne('http://localhost:3000/api/groups/91/details').flush({...item,name:'Renamed',themeColor:'#315da8'});
    expect(component.groups[0].name).toBe('Renamed');expect(component.editors[item.id]).toBeUndefined();
  });

});
