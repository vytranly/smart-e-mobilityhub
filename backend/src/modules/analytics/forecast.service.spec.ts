import { ForecastService } from './forecast.service';

describe('ForecastService', () => {
  const service = new ForecastService({} as never);

  it('computes 4-week weighted moving average (0.4, 0.3, 0.2, 0.1)', () => {
    expect(service.computeWeightedMovingAverage([10, 10, 10, 10])).toBe(10);
    // 20*0.4 + 10*0.3 + 5*0.2 + 0*0.1 = 8 + 3 + 1 + 0 = 12
    expect(service.computeWeightedMovingAverage([20, 10, 5, 0])).toBe(12);
    expect(service.computeWeightedMovingAverage([0, 0, 0, 0])).toBe(0);
  });
});
