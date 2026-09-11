import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ChatService } from '../../core/chat';

@Component({ selector: 'app-chat', imports: [FormsModule, RouterLink, DatePipe], providers: [ChatService], templateUrl: './chat.html', styleUrl: './chat.css' })
export class Chat {
  readonly chat = inject(ChatService);
  draft = '';
  constructor() { this.chat.open(Number(inject(ActivatedRoute).snapshot.paramMap.get('id'))); }
  async send() { if (await this.chat.send(this.draft)) this.draft = ''; }
}
