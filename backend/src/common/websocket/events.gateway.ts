import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL || ['http://localhost:3001', 'http://localhost:5173'],
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(EventsGateway.name);
  private readonly jwtService = new JwtService({
    secret: process.env.JWT_SECRET || 'vnu_hcm_super_secret_key',
  });

  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        (client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') ?? undefined);
      if (token) {
        const payload = this.jwtService.verify<{ sub?: string; id?: string; role?: string }>(token);
        const userId = payload.sub ?? payload.id;
        if (userId) {
          void client.join(`user:${userId}`);
        }
        if (payload.role === 'OPERATOR') {
          void client.join('operators');
        }
      }
    } catch {
      // Khách chưa đăng nhập vẫn được phép kết nối nhận hub:updated / iot:telemetry
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Socket disconnected: ${client.id}`);
  }

  @SubscribeMessage('hub:join')
  handleJoinHub(@ConnectedSocket() client: Socket, @MessageBody() hubId: string | number) {
    if (hubId !== undefined && hubId !== null) {
      void client.join(`hub:${hubId}`);
    }
  }

  @SubscribeMessage('hub:leave')
  handleLeaveHub(@ConnectedSocket() client: Socket, @MessageBody() hubId: string | number) {
    if (hubId !== undefined && hubId !== null) {
      void client.leave(`hub:${hubId}`);
    }
  }

  emitHubUpdate(hubId: number, payload: Record<string, unknown>) {
    if (!this.server) return;
    this.server.emit('hub:updated', { hubId, ...payload });
  }

  emitOperatorAlert(alert: { hubId: number; type: string; message: string }) {
    if (!this.server) return;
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
    if (!this.server) return;
    this.server.emit('iot:telemetry', payload);
  }

  emitChargingStarted(payload: {
    session_id: string;
    vehicle_id: string;
    charger_id: string;
    hub_id: string;
    user_id?: string | null;
  }) {
    if (!this.server) return;
    this.server.emit('charging:started', payload);
    if (payload.user_id) {
      this.server.to(`user:${payload.user_id}`).emit('charging:session_updated', {
        ...payload,
        status: 'CHARGING',
      });
    }
  }

  emitChargingCompleted(payload: {
    vehicle_id: string;
    charger_id: string;
    hub_id: string;
    battery_pct: number;
    user_id?: string | null;
  }) {
    if (!this.server) return;
    this.server.emit('charging:completed', payload);
    if (payload.user_id) {
      this.server.to(`user:${payload.user_id}`).emit('charging:session_updated', {
        ...payload,
        status: 'COMPLETED',
      });
    }
  }

  emitChargingQueueUpdated(hubId: string, queueLength: number) {
    if (!this.server) return;
    this.server.emit('charging:queue_updated', { hubId, queue_length: queueLength });
  }

  emitIncidentUpdated(payload: {
    incident_id: string;
    hub_id: string;
    status: string;
    severity: string;
    reported_by?: string;
  }) {
    if (!this.server) return;
    this.server.emit('incident:updated', payload);
    if (payload.severity === 'HIGH' && payload.status === 'OPEN') {
      this.emitOperatorAlert({
        hubId: Number(payload.hub_id),
        type: 'INCIDENT_HIGH',
        message: `Sự cố nghiêm trọng #${payload.incident_id} vừa được báo cáo tại Hub #${payload.hub_id}.`,
      });
    }
  }

  emitRedistributionUpdated(payload: {
    order_id: string;
    from_hub_id: string;
    to_hub_id: string;
    status: string;
  }) {
    if (!this.server) return;
    this.server.emit('redistribution:updated', payload);
  }
}
