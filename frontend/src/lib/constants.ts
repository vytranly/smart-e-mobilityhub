export const BUSINESS_CONSTANTS = {
  VND_PER_POINT: 100,
  CHARGE_RATE_VND_PER_KWH: 3500,
  KWH_PER_BATTERY_PCT: 0.05,
  MAX_DISCOUNT_PCT: 50,
  MIN_BALANCE_TO_RENT: 20000,
  MIN_BATTERY_TO_RENT_PCT: 15,
  RESERVATION_HOLD_MINUTES: 15,
  TRIP_RATES: {
    E_BIKE: { unlock: 2000, perMin: 500, label: '2.000đ + 500đ/phút' },
    E_MOTO: { unlock: 5000, perMin: 1000, label: '5.000đ + 1.000đ/phút' },
  },
} as const;
