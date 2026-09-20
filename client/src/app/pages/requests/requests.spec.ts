import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Requests, WorkflowRequest } from './requests';

const api='http://localhost:3000/api';
const row:WorkflowRequest={id:'123',type:'group-create',requester:'member',details:{name:'Proposed',description:'test'},status:'pending',requestedAt:'2026-09-20T00:00:00Z'};
describe('Resource requests',()=>{
 let page:Requests;let http:HttpTestingController;
 function load() {
  http.expectOne(`${api}/me`).flush({id:1,username:'member',role:'user'});
  http.expectOne(`${api}/groups`).flush([]);
  http.expectOne(`${api}/requests?scope=mine`).flush({items:[],nextCursor:null});
  http.expectOne(`${api}/requests?scope=review`).flush({items:[],nextCursor:null});
 }
 beforeEach(()=>{
  TestBed.configureTestingModule({imports:[Requests],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
  page=TestBed.createComponent(Requests).componentInstance;http=TestBed.inject(HttpTestingController);load();
 });
 afterEach(()=>http.verify());
 it('submits once and does not mark a pending proposal approved locally',()=>{
  page.form.name='Proposal';page.form.description='Description';page.submit();page.submit();
  const request=http.expectOne(`${api}/requests`);
  expect(request.request.body.requester).toBeUndefined();
  request.flush(row);load();
  expect(page.success()).toContain('until it is approved');expect(page.busy()).toBe(false);
 });
 it('keeps input and enables retry on failure',()=>{
  page.form.name='Keep this';page.submit();
  http.expectOne(`${api}/requests`).flush({message:'Duplicate pending request'},{status:409,statusText:'Conflict'});
  expect(page.form.name).toBe('Keep this');expect(page.error()).toContain('Duplicate');expect(page.busy()).toBe(false);
 });
 it('requires a reason before rejection and keeps it if review fails',()=>{
  page.decide(row,'reject');http.expectNone(`${api}/requests/123`);
  page.reasons[row.id]='Please clarify';page.decide(row,'reject');
  const request=http.expectOne(`${api}/requests/123`);expect(request.request.body).toEqual({action:'reject',reason:'Please clarify'});
  request.flush({message:'Already reviewed'},{status:409,statusText:'Conflict'});
  expect(page.reasons[row.id]).toBe('Please clarify');expect(page.busy()).toBe(false);
 });
 it('loads older history using its own cursor without losing current requests',()=>{
  page.mine.set([row]);page.cursors.set({mine:'cursor',review:null});page.loadMore('mine');
  http.expectOne(`${api}/requests?scope=mine&before=cursor`).flush({items:[row,{...row,id:'older'}],nextCursor:null});
  expect(page.mine().map(r=>r.id)).toEqual(['123','older']);
 });
 it('submits a report without choosing an outcome and keeps failed report details',()=>{
  page.form.type='system-ban';page.form.target='reported';page.form.reason='Repeated abuse';page.submit();
  const req=http.expectOne(`${api}/requests`);
  expect(req.request.body.type).toBe('system-ban');expect(req.request.body.target).toBe('reported');
  expect(req.request.body.status).toBeUndefined();
  req.flush({message:'Cannot report this account'},{status:403,statusText:'Forbidden'});
  expect(page.form.reason).toBe('Repeated abuse');expect(page.form.target).toBe('reported');
 });

});
