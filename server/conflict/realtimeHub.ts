import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { ConflictRealtimeEvent } from '../../shared/conflictTypes.ts';

/**
 * Authoritative WebSocket broadcast hub for /experience and /operations.
 * Server maintains all state and pushes real-time deltas on port 3000 (/ws/conflicts).
 */
class ConflictRealtimeHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<WebSocket>();

  public attach(server: http.Server, getInitPayload: () => ConflictRealtimeEvent): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
      const pathname = (request.url ?? '').split('?')[0];
      if (pathname !== '/ws' && pathname !== '/ws/conflicts') {
        return;
      }
      this.wss?.handleUpgrade(request, socket, head, (ws) => {
        this.wss?.emit('connection', ws, request);
      });
    });

    this.wss.on('connection', (socket) => {
      this.clients.add(socket);

      try {
        const initEvent = getInitPayload();
        socket.send(JSON.stringify(initEvent));
      } catch {
        // Ignore transient init serialization error
      }

      socket.on('close', () => {
        this.clients.delete(socket);
      });

      socket.on('error', () => {
        this.clients.delete(socket);
      });
    });
  }

  public broadcast(event: ConflictRealtimeEvent): void {
    const serialized = JSON.stringify(event);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(serialized);
        } catch {
          this.clients.delete(client);
        }
      }
    }
  }

  public getConnectedClientCount(): number {
    return this.clients.size;
  }
}

export const conflictRealtimeHub = new ConflictRealtimeHub();
