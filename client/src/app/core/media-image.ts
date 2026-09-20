import {Component,Input,OnChanges,OnDestroy,inject,signal,output} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Subscription} from 'rxjs';
@Component({selector:'app-media-image',template:`@if(url()){<img [src]="url()" [alt]="alt" [class.avatar]="avatar" (load)="loaded.emit()">} @else {<span role="img" [class.avatar]="avatar" [attr.aria-label]="alt">{{avatar ? fallback : failed() ? 'Image unavailable' : (id ? 'Loading…' : fallback)}}</span>}`,styles:[`:host{display:inline-block;max-width:100%}img{display:block;max-width:100%;max-height:420px;border-radius:12px;object-fit:contain}.avatar{width:40px;height:40px;border-radius:50%;object-fit:cover}span{font-size:12px;overflow-wrap:anywhere}span.avatar{display:grid;place-items:center;background:var(--brand-soft);color:var(--brand);font-weight:700;font-size:16px}`]})
export class MediaImage implements OnChanges,OnDestroy {
 @Input() id:string|null|undefined;@Input() alt='Shared image';@Input() avatar=false;@Input() fallback='?';
 loaded=output<void>();url=signal('');failed=signal(false);private http=inject(HttpClient);private request?:Subscription;
 ngOnChanges():void{this.clear();this.failed.set(false);if(!this.id)return;
  this.request=this.http.get('http://localhost:3000/api/media/'+encodeURIComponent(this.id),{responseType:'blob'}).subscribe({next:blob=>this.url.set(URL.createObjectURL(blob)),error:()=>this.failed.set(true)});
 }
 private clear():void{this.request?.unsubscribe();if(this.url())URL.revokeObjectURL(this.url());this.url.set('');}
 ngOnDestroy():void{this.clear();}
}
export function imageFile(event:Event):File|undefined {
 const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Choose a PNG, JPEG or WebP image up to 5 MB.');
 return file;
}
