import { BadRequestException } from '@nestjs/common';
import { StateMachineService } from './state-machine.service';

describe('StateMachineService', () => {
  const fsm = new StateMachineService();

  it('allows valid VEHICLE transitions', () => {
    expect(() => fsm.assertTransition('VEHICLE', 'AVAILABLE', 'RESERVED')).not.toThrow();
    expect(() => fsm.assertTransition('VEHICLE', 'RESERVED', 'IN_USE')).not.toThrow();
    expect(() => fsm.assertTransition('VEHICLE', 'IN_USE', 'AVAILABLE')).not.toThrow();
    expect(() => fsm.assertTransition('VEHICLE', 'AVAILABLE', 'CHARGING')).not.toThrow();
    expect(() => fsm.assertTransition('VEHICLE', 'CHARGING', 'AVAILABLE')).not.toThrow();
    expect(() => fsm.assertTransition('VEHICLE', 'MAINTENANCE', 'AVAILABLE')).not.toThrow();
  });

  it('rejects invalid VEHICLE transitions', () => {
    expect(() => fsm.assertTransition('VEHICLE', 'AVAILABLE', 'IN_USE')).toThrow(BadRequestException);
    expect(() => fsm.assertTransition('VEHICLE', 'MAINTENANCE', 'IN_USE')).toThrow(BadRequestException);
    expect(() => fsm.assertTransition('VEHICLE', 'CHARGING', 'RESERVED')).toThrow(BadRequestException);
  });

  it('validates PARKING_SLOT transitions', () => {
    expect(() => fsm.assertTransition('PARKING_SLOT', 'AVAILABLE', 'RESERVED')).not.toThrow();
    expect(() => fsm.assertTransition('PARKING_SLOT', 'RESERVED', 'OCCUPIED')).not.toThrow();
    expect(() => fsm.assertTransition('PARKING_SLOT', 'OCCUPIED', 'AVAILABLE')).not.toThrow();
    expect(() => fsm.assertTransition('PARKING_SLOT', 'MAINTENANCE', 'OCCUPIED')).toThrow(BadRequestException);
  });

  it('validates CHARGING_POINT transitions', () => {
    expect(() => fsm.assertTransition('CHARGING_POINT', 'AVAILABLE', 'CHARGING')).not.toThrow();
    expect(() => fsm.assertTransition('CHARGING_POINT', 'CHARGING', 'FAULT')).not.toThrow();
    expect(() => fsm.assertTransition('CHARGING_POINT', 'FAULT', 'AVAILABLE')).not.toThrow();
    expect(() => fsm.assertTransition('CHARGING_POINT', 'FAULT', 'CHARGING')).toThrow(BadRequestException);
  });
});
