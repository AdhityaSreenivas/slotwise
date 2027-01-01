import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('system', () => {
  it('reports health', async () => {
    const res = await request(createApp()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: 'up' });
  });

  it('answers unknown routes and broken JSON in the contract error shape', async () => {
    const app = createApp();
    const missing = await request(app).get('/api/v1/nope');
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ error: { code: 'NOT_FOUND', details: {} } });
    const broken = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(broken.status).toBe(400);
    expect(broken.body).toMatchObject({ error: { code: 'VALIDATION' } });
  });

  it('refuses a body over 50 kb', async () => {
    const res = await request(createApp())
      .post('/api/v1/auth/login')
      .send({ email: 'x'.repeat(60_000) });
    expect(res.status).toBe(413);
  });
});

describe('CORS', () => {
  it('rejects an unknown origin', async () => {
    const res = await request(createApp())
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: { code: 'ORIGIN_NOT_ALLOWED' } });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it.each(['https://slotwise.example', 'http://localhost:5173'])('allows %s', async (origin) => {
    const res = await request(createApp())
      .options('/api/v1/health')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
  });
});
