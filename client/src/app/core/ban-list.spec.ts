import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {BanList} from './ban-list';
describe('Ban directory',()=>{
 let component:BanList,http:HttpTestingController;
 beforeEach(()=>{TestBed.configureTestingModule({imports:[BanList],providers:[provideHttpClient(),provideHttpClientTesting()]});component=TestBed.createComponent(BanList).componentInstance;http=TestBed.inject(HttpTestingController);});
 afterEach(()=>http.verify());
 it('loads system bans and appends the next cursor page without duplicate requests',()=>{
  component.ngOnChanges();component.load();
  http.expectOne('http://localhost:3000/api/bans/system').flush({items:[{id:'1',username:'removed',displayName:'Removed'}],nextCursor:'next'});
  component.load();http.expectOne('http://localhost:3000/api/bans/system?before=next').flush({items:[{id:'2',username:'second',displayName:'Second'}],nextCursor:null});
  expect(component.rows().length).toBe(2);expect(component.cursor()).toBe(null);
 });
 it('uses the assigned group endpoint and clears records on access denial',()=>{
  component.groupId=7;component.ngOnChanges();http.expectOne('http://localhost:3000/api/groups/7/bans').flush({items:[{id:'one',username:'one',displayName:'One'}],nextCursor:'one'});
  component.load();http.expectOne('http://localhost:3000/api/groups/7/bans?before=one').flush({message:'Not assigned'},{status:403,statusText:'Forbidden'});
  expect(component.rows()).toEqual([]);expect(component.error()).toBe('Not assigned');expect(component.busy()).toBe(false);
 });
 it('cancels stale scope requests and resets the cursor',()=>{
  component.groupId=1;component.ngOnChanges();const old=http.expectOne('http://localhost:3000/api/groups/1/bans');
  component.groupId=2;component.ngOnChanges();expect(old.cancelled).toBe(true);
  http.expectOne('http://localhost:3000/api/groups/2/bans').flush({items:[],nextCursor:null});expect(component.rows()).toEqual([]);
 });
});
