import { Injectable, OnDestroy, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';

export interface OnlineMember {id:number;username:string;displayName:string;avatarId?:string|null;isGroupAdmin:boolean;}
interface ChatChannel {id:number;name:string;groupName:string;themeColor?:string;}
export interface ChatMessage {
  isGroupAdmin?:boolean;
  imageId?:string|null;
  avatarId?:string|null;
  id: string;
  channelId: number;
  clientId: string;
  senderId: number;
  username: string;
  displayName: string;
  text: string;
  createdAt: string;
}
interface Reply {
  ok: boolean;
  message?: ChatMessage | string;
  messages?: ChatMessage[];
  before?: string | null;
  channel?:ChatChannel;
  members?:OnlineMember[];
}

@Injectable()
export class ChatService implements OnDestroy {
  readonly online=signal<OnlineMember[]>([]);
  readonly messages = signal<ChatMessage[]>([]);
  readonly status = signal('Connecting…');
  readonly ready = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly channel = signal<ChatChannel | null>(null);
  readonly before = signal<string | null>(null);
  readonly loading = signal(false);
  readonly sending = signal(false);
  private socket?: Socket;
  private channelId = 0;
  private generation = 0;
  private retry?: { clientId: string; text: string; imageId?:string };

  private merge(rows: ChatMessage[]) {
    this.messages.update((current) =>
      [...new Map([...current, ...rows].map((m) => [m.id, m])).values()].sort((a, b) =>
        a.id.localeCompare(b.id),
      ),
    );
  }
  open(channelId: number) {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.channelId = channelId;
    const generation = ++this.generation;
    this.messages.set([]);
    this.online.set([]);
    this.channel.set(null);
    this.before.set(null);
    this.retry = undefined;
    this.ready.set(false);
    this.sending.set(false);
    this.loading.set(false);
    this.error.set('');
    this.notice.set('');
    this.status.set('Connecting…');
    const socket = (this.socket = io('http://localhost:3000', {
      auth: { token: localStorage.getItem('sessionToken') },
      autoConnect: false,
    }));
    socket.on('connect', async () => {
      this.status.set('Loading history…');
      this.ready.set(false);
      try {
        const result = await this.request('channel:join', { channelId });
        if (generation !== this.generation) return;
        // Replace with latest page on reconnect; older pages remain available via Load earlier.
        const recent = this.messages().filter(
          (m) => !result.messages?.length || m.id > result.messages[result.messages.length - 1].id,
        );
        this.messages.set(recent);
        this.merge(result.messages ?? []);
        this.channel.set(result.channel!);
        this.online.set(result.members??[]);
        this.before.set(result.before ?? null);
        this.ready.set(true);
        this.status.set('Connected');
        this.error.set('');
      } catch (e) {
        if (generation === this.generation) {
          this.error.set((e as Error).message);
          this.status.set('Unable to join');
        }
      }
    });
    socket.on('presence:roster',(event:{channelId:number;members:OnlineMember[];channel?:ChatChannel})=>{if(event.channelId!==this.channelId)return;this.online.set(event.members);if(event.channel)this.channel.set(event.channel);});
    socket.on('disconnect', () => {
      this.online.set([]);
      this.ready.set(false);
      this.status.set('Disconnected — reconnecting…');
    });
    socket.on('connect_error', () => {
      this.ready.set(false);
      this.status.set('Connection unavailable');
      this.error.set('Check the server connection. If your session expired, sign in again.');
    });
    socket.on('message:created', (message: ChatMessage) => {
      if (message.channelId === this.channelId) this.merge([message]);
    });
    socket.on(
      'presence:changed',
      (event: { channelId: number; username: string; action: string }) => {
        if (event.channelId === this.channelId)
          this.notice.set(`${event.username} ${event.action} the chat.`);
      },
    );
    socket.on('access:revoked', (event: { message: string }) => {
      socket.disconnect();
      this.ready.set(false);
      this.messages.set([]);
    this.online.set([]);
      this.channel.set(null);
      this.before.set(null);
      this.status.set('Access ended');
      this.error.set(event.message);
    });
    socket.connect();
  }
  private async request(event: string, payload: object): Promise<Reply> {
    if (!this.socket?.connected)
      throw new Error('Not connected. Wait for reconnection, then try again.');
    let reply: Reply;
    try {
      reply = await this.socket.timeout(8000).emitWithAck(event, payload);
    } catch {
      throw new Error('No confirmation received. Your text is kept; retry after reconnecting.');
    }
    if (!reply.ok)
      throw new Error(typeof reply.message === 'string' ? reply.message : 'Request failed.');
    return reply;
  }
  async send(text: string, imageId?:string): Promise<boolean> {
    if (this.sending() || !this.ready()) return false;
    if ((!text.trim() && !imageId) || text.length > 2000) {
      this.error.set('Enter 1–2000 characters.');
      return false;
    }
    const generation = this.generation;
    this.sending.set(true);
    this.error.set('');
    if (!this.retry || this.retry.text !== text || this.retry.imageId !== imageId)
      this.retry = { text, imageId, clientId: crypto.randomUUID() };
    try {
      const result = await this.request('message:send', {
        channelId: this.channelId,
        ...this.retry,
      });
      if (generation !== this.generation) return false;
      this.merge([result.message as ChatMessage]);
      this.retry = undefined;
      return true;
    } catch (e) {
      if (generation === this.generation) this.error.set((e as Error).message);
      return false;
    } finally {
      if (generation === this.generation) this.sending.set(false);
    }
  }
  async earlier() {
    if (!this.before() || this.loading() || !this.ready()) return;
    const generation = this.generation;
    this.loading.set(true);
    try {
      const result = await this.request('channel:history', {
        channelId: this.channelId,
        before: this.before(),
      });
      if (generation !== this.generation) return;
      this.merge(result.messages ?? []);
      this.before.set(result.before ?? null);
    } catch (e) {
      if (generation === this.generation) this.error.set((e as Error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  ngOnDestroy() {
    ++this.generation;
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
  }
}
