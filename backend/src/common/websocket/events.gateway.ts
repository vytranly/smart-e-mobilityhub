import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

  @WebSocketGateway({
    cors: {
     origin: process.env.FRONTEND_URL || ['http://localhost:3001', 'http://localhost:5173'],
      credentials: true,
    },
  })

export class EventsGateway {
  @WebSocketServer()
  server: Server;

  emitHubUpdate(hubId: number, payload: Record<string, unknown>) {
    this.server.emit('hub:updated', { hubId, ...payload });
  }
  emitOperatorAlert(alert: { hubId: number; type: string; message: string }) {
    this.server.emit('operator:alert', alert);
  }
  emitTelemetry(payload: {
    timestamp: string;
    tick: number;
    updates: Array<{
      vehicle_id: string;
      hub_id: string | null;
      status: string;
      battery_pct: number;
    }>;
  }) {
    this.server.emit('iot:telemetry', payload);
  }

  emitChargingCompleted(payload: {
    vehicle_id: string;
    charger_id: string;
    hub_id: string;
    battery_pct: number;
  }) {
    this.server.emit('charging:completed', payload);
  }
}
