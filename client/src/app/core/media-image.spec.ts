import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController,provideHttpClientTesting} from '@angular/common/http/testing';
import {MediaImage,imageFile} from './media-image';
describe('Protected images',()=>{
 it('fetches a blob without credentials in the URL and releases it when removed',()=>{
  TestBed.configureTestingModule({imports:[MediaImage],providers:[provideHttpClient(),provideHttpClientTesting()]});
  const component=TestBed.createComponent(MediaImage).componentInstance,http=TestBed.inject(HttpTestingController);
  const create=vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:preview');const revoke=vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
  component.id='abc';component.ngOnChanges();const request=http.expectOne('http://localhost:3000/api/media/abc');expect(request.request.responseType).toBe('blob');request.flush(new Blob(['image'],{type:'image/webp'}));
  expect(component.url()).toBe('blob:preview');component.ngOnDestroy();expect(revoke).toHaveBeenCalledWith('blob:preview');http.verify();create.mockRestore();revoke.mockRestore();
 });
 it('rejects unsupported or oversized uploads before sending',()=>{
  for(const file of [new File(['svg'],'vector.svg',{type:'image/svg+xml'}),new File([new Uint8Array(5*1024*1024+1)],'large.png',{type:'image/png'})]){
   expect(()=>imageFile({target:{files:[file],value:'x'}} as unknown as Event)).toThrow('5 MB');
  }
 });
});
