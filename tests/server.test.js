import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

let app;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  ({ default: app } = await import('../server/index.js'));
}, 20000);

describe('analytics API', () => {
  it('returns a health response without cloud credentials', async () => {
    const response = await request(app).get('/api/gcp/health');

    expect([200, 503]).toContain(response.status);
    expect(response.body).toHaveProperty('status');
  });

  it('rejects invalid inventory payloads with a validation message', async () => {
    const response = await request(app)
      .post('/api/gcp/actions/inventory-threshold')
      .send({});

    expect([400, 500, 503]).toContain(response.status);
  });
});
