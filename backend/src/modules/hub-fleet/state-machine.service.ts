import { BadRequestException, Injectable } from '@nestjs/common';

export type EntityType = 'VEHICLE' | 'PARKING_SLOT' | 'CHARGING_POINT';

const TRANSITION_RULES: Record<EntityType, Record<string, string[]>> = {
  VEHICLE: {
    AVAILABLE: ['RESERVED', 'CHARGING', 'MAINTENANCE'],
    RESERVED: ['IN_USE', 'AVAILABLE', 'MAINTENANCE'],
    IN_USE: ['AVAILABLE', 'CHARGING', 'MAINTENANCE'],
    CHARGING: ['AVAILABLE', 'MAINTENANCE'],
    MAINTENANCE: ['AVAILABLE'],
  },
  PARKING_SLOT: {
    AVAILABLE: ['RESERVED', 'OCCUPIED', 'MAINTENANCE'],
    RESERVED: ['OCCUPIED', 'AVAILABLE', 'MAINTENANCE'],
    OCCUPIED: ['AVAILABLE', 'MAINTENANCE'],
    MAINTENANCE: ['AVAILABLE'],
  },
  CHARGING_POINT: {
    AVAILABLE: ['CHARGING', 'FAULT', 'MAINTENANCE'],
    CHARGING: ['AVAILABLE', 'FAULT'],
    FAULT: ['MAINTENANCE', 'AVAILABLE'],
    MAINTENANCE: ['AVAILABLE'],
  },
};

@Injectable()
export class StateMachineService {
  assertTransition(entity: EntityType, currentStatus: string, targetStatus: string): void {
    if (currentStatus === targetStatus) return;

    const allowedTargets = TRANSITION_RULES[entity]?.[currentStatus] || [];
    if (!allowedTargets.includes(targetStatus)) {
      throw new BadRequestException(
        `Chuyển trạng thái không hợp lệ cho ${entity}: không thể chuyển từ ${currentStatus} sang ${targetStatus}.`,
      );
    }
  }
}