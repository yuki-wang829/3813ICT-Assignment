import {MediaImage,imageFile} from '../../core/media-image';
import {
  Component,
  ElementRef,
  afterEveryRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { ChatService } from '../../core/chat';
import { SessionUser } from '../../core/auth';
interface Group {
  minimumAge?:number;
  id: number;
  name: string;
  members: string[];
}
interface Channel {
  id: number;
  groupId: number;
  name: string;
  description: string;
  members: string[];
}

@Component({
  selector: 'app-chat',
  imports: [FormsModule, RouterLink, DatePipe,MediaImage],
  providers: [ChatService],
  templateUrl: './chat.html',
  styleUrl: './chat.css',
})
export class Chat {
  readonly chat = inject(ChatService);
  readonly user = signal<SessionUser | null>(null);
  readonly groups = signal<Group[]>([]);
  readonly channels = signal<Channel[]>([]);
  readonly selected = signal(0);
  readonly search = signal('');
  readonly showList = signal(false);
  readonly directoryError = signal('');
  readonly directoryLoading = signal(true);
  readonly unread = signal(false);
  readonly messageList = viewChild<ElementRef<HTMLElement>>('messageList');
  readonly conversations = computed(() =>
    this.groups()
      .map((group) => ({
        ...group,
        channels: this.channels().filter(
          (c) =>
            c.groupId === group.id &&
            `${group.name} ${c.name}`.toLowerCase().includes(this.search().toLowerCase()),
        ),
      }))
      .filter((g) => g.channels.length),
  );
  draft = '';
  attachment=signal<string|null>(null);
  uploading=signal(false);
  uploadError=signal('');
  private http=inject(HttpClient);
  private attachments=new Map<number,string>();
  private drafts = new Map<number, string>();
  private nearBottom = true;
  private lastId = '';
  private pinned = false;
  private earlierHeight = 0;
  private earlierTop = 0;
  constructor() {
    const http = inject(HttpClient);
    forkJoin({
      user: http.get<SessionUser>('http://localhost:3000/api/me'),
      groups: http.get<Group[]>('http://localhost:3000/api/groups'),
      channels: http.get<Channel[]>('http://localhost:3000/api/channels'),
    })
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: ({ user, groups, channels }) => {
          this.user.set(user);
          this.groups.set(groups.filter((g) => g.members.includes(user.username) && (!(g.minimumAge ?? 0) || (typeof user.age === 'number' && user.age >= g.minimumAge!))));
          this.channels.set(channels.filter((c) => this.groups().some(g => g.id === c.groupId)));
          this.directoryLoading.set(false);
        },
        error: () => {
          this.directoryLoading.set(false);
          this.directoryError.set('Could not load your conversations. Refresh to retry.');
        },
      });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.drafts.set(this.selected(), this.draft);
        const id = Number(params.get('id'));
        this.selected.set(id);
        this.attachment.set(this.attachments.get(id)??null);
        this.uploadError.set('');
        this.draft = this.drafts.get(id) ?? '';
        this.showList.set(false);
        this.nearBottom = true;
        this.lastId = '';
        this.pinned = false;
        this.unread.set(false);
        this.chat.open(id);
      });
    afterEveryRender(() => {
      const el = this.messageList()?.nativeElement;
      if (!el) return;
      if (this.pinned && !this.chat.loading()) {
        el.scrollTop = this.earlierTop + el.scrollHeight - this.earlierHeight;
        this.pinned = false;
      }
      const latest = this.chat.messages().at(-1)?.id ?? '';
      if (latest && latest !== this.lastId) {
        if (this.nearBottom) el.scrollTop = el.scrollHeight;
        else this.unread.set(true);
      }
      this.lastId = latest;
    });
  }
  onScroll() {
    const el = this.messageList()?.nativeElement;
    if (!el) return;
    this.nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 70;
    if (this.nearBottom) this.unread.set(false);
  }
  latest() {
    const el = this.messageList()?.nativeElement;
    if (el) el.scrollTop = el.scrollHeight;
    this.nearBottom = true;
    this.unread.set(false);
  }
  async earlier() {
    const el = this.messageList()?.nativeElement;
    if (!el) return;
    this.earlierHeight = el.scrollHeight;
    this.earlierTop = el.scrollTop;
    this.pinned = true;
    await this.chat.earlier();
  }
  keydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void this.send();
    }
  }
  async send() {
    if(this.uploading())return;
    const id = this.selected();
    if ((await this.chat.send(this.draft,this.attachment()??undefined)) && id === this.selected()) {
      this.draft = '';
      this.drafts.delete(id);
      this.attachments.delete(id);this.attachment.set(null);
      this.latest();
    }
  }
  uploadImage(event:Event):void {
    if(this.uploading()||this.chat.sending())return;
    let file;try{file=imageFile(event);}catch(e){this.uploadError.set((e as Error).message);return;}if(!file)return;
    const id=this.selected();this.uploading.set(true);this.uploadError.set('');
    this.http.post<{id:string}>(`http://localhost:3000/api/media/chat?channelId=${id}`,file,{headers:{'Content-Type':file.type}}).subscribe({next:result=>{this.attachments.set(id,result.id);if(this.selected()===id)this.attachment.set(result.id);this.uploading.set(false);},error:e=>{this.uploading.set(false);this.uploadError.set(e.error?.message||'Unable to upload image. Choose the image again to retry.');}});
  }
  removeImage():void{this.attachments.delete(this.selected());this.attachment.set(null);}
  imageLoaded():void{if(this.nearBottom)this.latest();}
  newDay(index: number) {
    const rows = this.chat.messages();
    return (
      index === 0 ||
      new Date(rows[index].createdAt).toDateString() !==
        new Date(rows[index - 1].createdAt).toDateString()
    );
  }
}
