import { beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ handlers: {} as Record<string, (...args: any[]) => any>, ack: vi.fn(), socket: {} as any }));
vi.mock('socket.io-client', () => ({ io: () => mock.socket }));
import { ChatService, ChatMessage } from './chat';
const message: ChatMessage = { id: '000000000000000000000001', channelId: 1, clientId: 'client-message-001', senderId: 1, username: 'user', displayName: 'User', text: 'Hello', createdAt: new Date().toISOString() };
describe('ChatService', () => {
 let service: ChatService;
 beforeEach(() => {
  mock.handlers = {}; mock.ack.mockReset();
  mock.socket = { connected: true, on: vi.fn((event, handler) => {mock.handlers[event]=handler;}), connect: vi.fn(), disconnect: vi.fn(), removeAllListeners: vi.fn(), timeout: () => ({emitWithAck:mock.ack}) };
  service = new ChatService(); service.open(1);
 });
 async function join() {
  mock.ack.mockResolvedValueOnce({ok:true,channel:{id:1,name:'general',groupName:'General'},messages:[message],before:null});
  await mock.handlers['connect']();
 }
 it('loads history and merges duplicate live events by saved message ID',async()=>{
  await join();mock.handlers['message:created'](message);
  expect(service.ready()).toBe(true);expect(service.messages()).toHaveLength(1);
 });
 it('reuses the client identifier after timeout, allowing a safe retry',async()=>{
  await join();mock.ack.mockRejectedValueOnce(new Error('timeout'));
  expect(await service.send('Retry')).toBe(false);
  const first=mock.ack.mock.calls.at(-1)![1];
  mock.ack.mockResolvedValueOnce({ok:true,message:{...message,text:'Retry',id:'000000000000000000000002'}});
  expect(await service.send('Retry')).toBe(true);
  expect(mock.ack.mock.calls.at(-1)![1].clientId).toBe(first.clientId);
 });
 it('clears messages when access ends and cleans up listeners',async()=>{
  await join();mock.handlers['access:revoked']({message:'Removed'});
  expect(service.messages()).toEqual([]);expect(service.ready()).toBe(false);
  service.ngOnDestroy();expect(mock.socket.removeAllListeners).toHaveBeenCalled();expect(mock.socket.disconnect).toHaveBeenCalled();
 });
 it('keeps previous history when loading an earlier page fails',async()=>{
  await join();service.before.set(message.id);mock.ack.mockRejectedValueOnce(new Error('offline'));
  await service.earlier();expect(service.messages()).toEqual([message]);expect(service.before()).toBe(message.id);expect(service.loading()).toBe(false);
 });
 it('clears previous channel history and ignores a late join response',async()=>{
  let resolve!: (value: unknown) => void;
  mock.ack.mockReturnValueOnce(new Promise(r=>{resolve=r;}));
  const pending=mock.handlers['connect']();
  service.messages.set([message]);service.open(2);
  expect(service.messages()).toEqual([]);expect(service.ready()).toBe(false);
  resolve({ok:true,channel:{id:1,name:'old',groupName:'Old'},messages:[message],before:null});
  await pending;expect(service.messages()).toEqual([]);expect(service.channel()).toBe(null);
 });
 it('sends image-only messages and includes the image in retry identity',async()=>{
  await join();mock.ack.mockRejectedValueOnce(new Error('timeout'));
  expect(await service.send('', 'image-one')).toBe(false);
  const first=mock.ack.mock.calls.at(-1)![1];expect(first.imageId).toBe('image-one');
  mock.ack.mockRejectedValueOnce(new Error('timeout'));await service.send('', 'image-one');
  expect(mock.ack.mock.calls.at(-1)![1].clientId).toBe(first.clientId);
  mock.ack.mockResolvedValueOnce({ok:true,message:{...message,imageId:'image-two'}});await service.send('', 'image-two');
  expect(mock.ack.mock.calls.at(-1)![1].clientId).not.toBe(first.clientId);
 });

 it('applies current-channel roster and theme updates, ignores other channels and clears on disconnect',async()=>{
  await join();
  const members=[{id:1,username:'user',displayName:'User',isGroupAdmin:true}];
  mock.handlers['presence:roster']({channelId:1,members,channel:{id:1,name:'edited',groupName:'Group',themeColor:'#118866'}});
  expect(service.online()).toEqual(members);expect(service.channel()?.themeColor).toBe('#118866');
  mock.handlers['presence:roster']({channelId:2,members:[]});expect(service.online()).toEqual(members);
  mock.handlers['disconnect']();expect(service.online()).toEqual([]);
 });

});
