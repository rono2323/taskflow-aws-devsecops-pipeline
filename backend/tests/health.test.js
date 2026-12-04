// Keep the rate limiter out of the way for the test run (config is read at require time)
process.env.RATE_LIMIT_MAX = '10000';

const request = require('supertest');
const app = require('../src/server');
const { connectTestDb, disconnectTestDb } = require('./dbHelper');

describe('GET /health', () => {
  beforeAll(connectTestDb);
  afterAll(disconnectTestDb);

  it('returns 200 with status ok when the database is connected', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
    expect(typeof res.body.uptime).toBe('number');
    expect(typeof res.body.timestamp).toBe('string');
  });
});
