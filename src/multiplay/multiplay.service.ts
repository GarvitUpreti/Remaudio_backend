// multiplay.service.ts
import { Injectable } from '@nestjs/common';
import { Socket, Server } from 'socket.io';

const MAX_FOLLOWERS = 10;
const HOST_GRACE_MS = 30_000; // how long a room survives a host disconnect (reconnects, page blips)

interface Room {
  hostClientId: string; // stable per page load, survives socket reconnects
  hostSocketId: string | null; // null while the host is reconnecting
  followers: Set<string>;
  stalled: Set<string>; // followers that can't play right now (ad, buffering); the host waits for them
  state: any; // last playback state from the host, replayed to joiners
  closeTimer?: NodeJS.Timeout;
}

@Injectable()
export class MultiplayService {
  private rooms = new Map<string, Room>();
  private socketToRoom = new Map<string, string>();

  join(roomId: string, role: 'host' | 'follower', clientId: string, client: Socket): string {
    let room = this.rooms.get(roomId);

    if (role === 'host') {
      if (room && room.hostClientId !== clientId) return 'Room already exists with different host';
      if (!room) {
        room = { hostClientId: clientId, hostSocketId: null, followers: new Set(), stalled: new Set(), state: null };
        this.rooms.set(roomId, room);
      }
      clearTimeout(room.closeTimer); // host came back within the grace period
      room.hostSocketId = client.id;
      client.emit('room_waiting', { count: room.stalled.size });
    } else {
      if (!room) return 'Room not found - check room ID or wait for host to create it';
      if (room.followers.size >= MAX_FOLLOWERS) return `Room is full - maximum ${MAX_FOLLOWERS} followers allowed`;
      room.followers.add(client.id);
      if (room.state) client.emit('sync_state', room.state);
    }

    client.join(roomId);
    this.socketToRoom.set(client.id, roomId);
    return 'joined';
  }

  // Only the host may publish; the room comes from the server's own mapping, not the payload.
  publishState(client: Socket, state: any): boolean {
    const roomId = this.socketToRoom.get(client.id);
    const room = roomId && this.rooms.get(roomId);
    if (!room || room.hostSocketId !== client.id) return false;
    room.state = state;
    client.to(roomId).emit('sync_state', state);
    return true;
  }

  // A follower reports whether it's stalled; the host hears how many it's waiting for.
  setStalled(client: Socket, server: Server, stalled: boolean) {
    const roomId = this.socketToRoom.get(client.id);
    const room = roomId && this.rooms.get(roomId);
    if (!room || !room.followers.has(client.id)) return;
    const changed = stalled ? !room.stalled.has(client.id) : room.stalled.has(client.id);
    if (!changed) return;
    if (stalled) room.stalled.add(client.id);
    else room.stalled.delete(client.id);
    this.notifyHost(room, server);
  }

  private notifyHost(room: Room, server: Server) {
    if (room.hostSocketId) server.to(room.hostSocketId).emit('room_waiting', { count: room.stalled.size });
  }

  leave(client: Socket, server: Server, graceful: boolean) {
    const roomId = this.socketToRoom.get(client.id);
    if (!roomId) return;
    this.socketToRoom.delete(client.id);
    client.leave(roomId);

    const room = this.rooms.get(roomId);
    if (!room) return;

    if (room.hostSocketId !== client.id) {
      room.followers.delete(client.id);
      if (room.stalled.delete(client.id)) this.notifyHost(room, server);
      return;
    }

    room.hostSocketId = null;
    if (graceful) this.close(roomId, server, 'Host left the room');
    else room.closeTimer = setTimeout(() => this.close(roomId, server, 'Host disconnected'), HOST_GRACE_MS);
  }

  private close(roomId: string, server: Server, reason: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    clearTimeout(room.closeTimer);
    room.followers.forEach((id) => this.socketToRoom.delete(id));
    this.rooms.delete(roomId);
    server.to(roomId).emit('room_closed', { reason });
    server.in(roomId).socketsLeave(roomId);
  }
}
