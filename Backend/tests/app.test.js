import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/coriander-tests';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-jwt-tests-123';
process.env.CLIENT_URL = 'http://localhost:5173';

const { default: app } = await import('../app.js');

test('health endpoint returns the standard success response', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    success: true,
    message: 'API is healthy',
    data: { status: 'ok' },
  });
});

test('unknown endpoints return the standard error response', async () => {
  const response = await request(app).get('/api/not-a-route');
  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Route not found: GET /api/not-a-route');
  assert.deepEqual(response.body.errors, []);
});

test('parent, student, fee, and staff routes require an authenticated account', async () => {
  const endpoints = [
    ['/api/parent/dashboard', 'get'],
    ['/api/parent/students/000000000000000000000001', 'get'],
    ['/api/student/parents', 'get'],
    ['/api/fee-schedules', 'get'],
    ['/api/staff', 'get'],
    ['/api/staff', 'post'],
    ['/api/staff/000000000000000000000001/reset-login', 'post'],
    ['/api/staff/dashboard', 'get'],
    ['/api/staff/attendance?courseId=000000000000000000000001&date=2026-12-02', 'get'],
    ['/api/staff/attendance', 'put'],
    ['/api/admin/attendance?startDate=2026-11-01&endDate=2026-12-02', 'get'],
    ['/api/staff/courses/000000000000000000000001/exam-completed', 'patch'],
    ['/api/staff/courses/000000000000000000000001/registrations/000000000000000000000002', 'patch'],
    ['/api/staff/courses/000000000000000000000001/results/release', 'post'],
    ['/api/announcements', 'get'],
    ['/api/announcements/recipients', 'get'],
    ['/api/announcements/manage', 'get'],
    ['/api/announcements', 'post'],
    ['/api/announcements/000000000000000000000001', 'patch'],
    ['/api/announcements/000000000000000000000001', 'delete'],
    ['/api/push/config', 'get'],
    ['/api/push/subscriptions', 'post'],
    ['/api/push/subscriptions', 'delete'],
    ['/api/auth/profile-picture', 'patch'],
  ];
  for (const [path, method] of endpoints) {
    const response = await request(app)[method](path);
    assert.equal(response.status, 401, `${method.toUpperCase()} ${path} should require authentication`);
  }
});

