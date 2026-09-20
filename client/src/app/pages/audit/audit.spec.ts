import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController,provideHttpClientTesting} from '@angular/common/http/testing';
import {provideRouter} from '@angular/router';
import {Audit} from './audit';
const api='http://localhost:3000/api/audit';
describe('Audit log',()=>{
 let page:Audit;let http:HttpTestingController;
 beforeEach(()=>{TestBed.configureTestingModule({imports:[Audit],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});page=TestBed.createComponent(Audit).componentInstance;http=TestBed.inject(HttpTestingController);http.expectOne(api).flush({items:[],types:['request.decision'],nextCursor:null});});
 afterEach(()=>http.verify());
 it('applies filters and paginates the applied filter even while the draft changes',()=>{
  page.filters={type:'request.decision',from:'2026-09-01',to:'2026-09-20'};page.load();
  const req=http.expectOne(r=>r.url===api);expect(req.request.params.get('type')).toBe('request.decision');
  const row={id:'1',type:'request.decision',actor:'root',resource:'abc',occurredAt:'2026-09-20T00:00:00Z'};
  req.flush({items:[row],types:['request.decision'],nextCursor:'cursor'});
  page.filters.type='';page.load(true);page.load(true);
  const more=http.expectOne(r=>r.url===api);expect(more.request.params.get('type')).toBe('request.decision');expect(more.request.params.get('before')).toBe('cursor');
  more.flush({items:[row,{...row,id:'2'}],types:['request.decision'],nextCursor:null});expect(page.rows().length).toBe(2);
 });
 it('clears stale results when applying filters and displays authorization failures',()=>{
  page.load();http.expectOne(api).flush({message:'Super Administrator permission required.'},{status:403,statusText:'Forbidden'});
  expect(page.busy()).toBe(false);expect(page.rows()).toEqual([]);expect(page.error()).toContain('Super Administrator');
 });
});
