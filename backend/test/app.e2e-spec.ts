import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Smart E-Mobility Hub (E2E)', () => {
  let app: INestApplication;
  let operatorToken: string;
  let studentToken: string;
  let firstHubId: string;

  beforeAll(async () => {
    (BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
      return this.toString();
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 30000);

  afterAll(async () => {
    await app.close();
  }, 15000);

  it('GET /api/hubs is public and returns hubs with stats', async () => {
    const res = await request(app.getHttpServer()).get('/api/hubs').expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    firstHubId = res.body[0].id;
    expect(res.body[0].stats).toHaveProperty('occupancy_pct');
  });

  it('GET /api/incentives/hubs/:hubId/preview is public for guests', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/incentives/hubs/${firstHubId}/preview`)
      .expect(200);
    expect(res.body).toHaveProperty('discount_pct');
    expect(res.body).toHaveProperty('bonus_points');
  });

  it('POST /api/auth/login authenticates OPERATOR and STUDENT and enforces RBAC', async () => {
    const opRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ phone: '0912345678', password: 'Password123' })
      .expect(201);
    operatorToken = opRes.body.access_token;
    expect(opRes.body.user.role).toBe('OPERATOR');

    const svRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ phone: '0901112221', password: 'Password123' })
      .expect(201);
    studentToken = svRes.body.access_token;
    expect(svRes.body.user.role).toBe('STUDENT');

    // STUDENT bị chặn truy cập Dashboard Operator (403)
    await request(app.getHttpServer())
      .get('/api/operations/dashboard')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    // OPERATOR truy cập Dashboard thành công (200)
    const dashRes = await request(app.getHttpServer())
      .get('/api/operations/dashboard')
      .set('Authorization', `Bearer ${operatorToken}`)
      .expect(200);
    expect(dashRes.body).toHaveProperty('summary');
    expect(dashRes.body).toHaveProperty('hubs');
  });

  it('2-step QR top-up is idempotent (does not double-credit)', async () => {
    const beforeWallet = await request(app.getHttpServer())
      .get('/api/billing/wallet')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    const startBalance = Number(beforeWallet.body.wallet_balance);

    const initRes = await request(app.getHttpServer())
      .post('/api/billing/topup/init')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ amount: 10000 })
      .expect(201);
    expect(initRes.body.status).toBe('PENDING');
    const txId = initRes.body.transaction_id;

    const confirm1 = await request(app.getHttpServer())
      .post('/api/billing/topup/confirm')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ transaction_id: txId })
      .expect(201);
    expect(confirm1.body.already_confirmed).toBe(false);
    expect(Number(confirm1.body.wallet_balance)).toBe(startBalance + 10000);

    // Gọi xác nhận lần 2 phải trả already_confirmed = true, không cộng thêm tiền
    const confirm2 = await request(app.getHttpServer())
      .post('/api/billing/topup/confirm')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ transaction_id: txId })
      .expect(201);
    expect(confirm2.body.already_confirmed).toBe(true);
    expect(Number(confirm2.body.wallet_balance)).toBe(startBalance + 10000);
  });

  it('POST /api/incentives/rules rejects invalid condition_json via Zod (400)', async () => {
    await request(app.getHttpServer())
      .post('/api/incentives/rules')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        rule_name: 'Invalid Rule Test',
        rule_type: 'OFF_PEAK_CHARGE',
        condition_json: { start_hour: 25, end_hour: 25 },
        discount_pct: 10,
        reward_points: 5,
      })
      .expect(400);
  });

  it('Module 8 Analytics endpoints (summary, heatmap, forecasts) return valid data', async () => {
    const sumRes = await request(app.getHttpServer())
      .get('/api/analytics/summary?days=28')
      .set('Authorization', `Bearer ${operatorToken}`)
      .expect(200);
    expect(sumRes.body).toHaveProperty('peak_hour_vn');

    const heatRes = await request(app.getHttpServer())
      .get('/api/analytics/heatmap?metric=departures')
      .set('Authorization', `Bearer ${operatorToken}`)
      .expect(200);
    expect(Array.isArray(heatRes.body.matrix)).toBe(true);

    const forecastRes = await request(app.getHttpServer())
      .get(`/api/analytics/forecasts?hub_id=${firstHubId}&hours=24`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .expect(200);
    expect(Array.isArray(forecastRes.body)).toBe(true);
    expect(forecastRes.body.length).toBeGreaterThan(0);
  }, 20000);

  it('Module 9 What-if Simulation runs cleanly in RAM without mutating DB', async () => {
    const simRes = await request(app.getHttpServer())
      .post('/api/simulation/run')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        scenario_name: 'E2E Test Scenario',
        target_hub_id: firstHubId,
        extra_arrivals: 5,
        extra_departures: 8,
        extra_charge_requests: 3,
        faulty_chargers_count: 1,
        force_hub_full: false,
        save_scenario: false,
      })
      .expect(201);
    expect(simRes.body).toHaveProperty('result_metrics');
    expect(simRes.body.result_metrics).toHaveProperty('service_level_pct');
    expect(Array.isArray(simRes.body.recommendations)).toBe(true);
  });
});
