// multiplay.gateway.ts
// Responses go back as socket.io acknowledgements (the handler's return value).
import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  OnGatewayDisconnect,
  WebSocketServer,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { MultiplayService } from './multiplay.service';

@WebSocketGateway({
  cors: {
    origin: ['http://localhost:5173', process.env.FRONTEND_URL],
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class MultiplayGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(private readonly multiplayService: MultiplayService) {}

  handleDisconnect(client: Socket) {
    this.multiplayService.leave(client, this.server, false);
  }

  // Clock sync: clients estimate their offset to this clock (NTP-style).
  @SubscribeMessage('time_sync')
  handleTimeSync() {
    return Date.now();
  }

  @SubscribeMessage('join_room')
  handleJoinRoom(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    const { roomId, role, clientId } = data ?? {};
    if (typeof roomId !== 'string' || typeof clientId !== 'string' || !['host', 'follower'].includes(role)) {
      return { success: false, message: 'Invalid room data' };
    }
    const message = this.multiplayService.join(roomId, role, clientId, client);
    return { success: message === 'joined', message };
  }

  @SubscribeMessage('playback_event')
  handlePlaybackEvent(@MessageBody() state: any, @ConnectedSocket() client: Socket) {
    if (!this.multiplayService.publishState(client, state)) {
      client.emit('playback_error', { message: 'Not the host of an active room' });
    }
  }

  @SubscribeMessage('member_status')
  handleMemberStatus(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    this.multiplayService.setStalled(client, this.server, data?.stalled === true);
  }

  @SubscribeMessage('leave_room')
  handleLeaveRoom(@ConnectedSocket() client: Socket) {
    this.multiplayService.leave(client, this.server, true);
    return { success: true };
  }
}
