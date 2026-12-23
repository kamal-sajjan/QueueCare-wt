import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { authenticateToken, authorizeRole } from '../src/middleware/auth.js';
import { generateNextToken, withBookingLock } from '../src/utils/tokenGenerator.js';
import { maskPatientName } from '../src/routes/queueRoutes.js';
import { createApp } from '../src/app.js';

function createMockResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('authenticateToken rejects missing Authorization header', () => {
  process.env.JWT_SECRET = 'test_secret';
  const req = { headers: {} };
  const res = createMockResponse();
  let nextCalled = false;

  authenticateToken(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, 'Authentication required');
});

test('authenticateToken rejects invalid token and accepts valid token', () => {
  process.env.JWT_SECRET = 'test_secret';

  const badReq = { headers: { authorization: 'Bearer invalid.jwt.token' } };
  const badRes = createMockResponse();
  authenticateToken(badReq, badRes, () => {});
  assert.equal(badRes.statusCode, 403);

  const token = jwt.sign({ id: 1, email: 'admin@cueuecare.com', role: 'admin' }, 'test_secret');
  const goodReq = { headers: { authorization: `Bearer ${token}` } };
  const goodRes = createMockResponse();
  let nextCalled = false;

  authenticateToken(goodReq, goodRes, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(goodReq.user.role, 'admin');
});

test('authorizeRole enforces allowed roles', () => {
  const middleware = authorizeRole('admin', 'doctor');

  const deniedReq = { user: { id: 2, role: 'patient' } };
  const deniedRes = createMockResponse();
  let deniedNext = false;
  middleware(deniedReq, deniedRes, () => {
    deniedNext = true;
  });
  assert.equal(deniedNext, false);
  assert.equal(deniedRes.statusCode, 403);

  const allowedReq = { user: { id: 1, role: 'doctor' } };
  const allowedRes = createMockResponse();
  let allowedNext = false;
  middleware(allowedReq, allowedRes, () => {
    allowedNext = true;
  });
  assert.equal(allowedNext, true);
});

test('generateNextToken formats sequential Q-tokens from maxToken', async () => {
  const fakeConnection = {
    async execute() {
      return [[{ maxToken: 11 }]];
    }
  };

  const token = await generateNextToken(fakeConnection, '2026-12-18');
  assert.equal(token, 'Q012');

  const emptyConnection = {
    async execute() {
      return [[{ maxToken: 0 }]];
    }
  };
  const firstToken = await generateNextToken(emptyConnection, '2026-12-18');
  assert.equal(firstToken, 'Q001');
});

test('withBookingLock acquires and always releases MySQL lock', async () => {
  const queries = [];
  const fakeConnection = {
    async execute(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('GET_LOCK')) {
        return [[{ lock_acquired: 1 }]];
      }
      return [[]];
    }
  };

  const result = await withBookingLock(fakeConnection, '2026-12-18', async () => 'ok');
  assert.equal(result, 'ok');
  assert.equal(queries.length, 2);
  assert.ok(queries[0].sql.includes('GET_LOCK'));
  assert.ok(queries[1].sql.includes('RELEASE_LOCK'));

  await assert.rejects(
    () =>
      withBookingLock(fakeConnection, '2026-12-18', async () => {
        throw new Error('boom');
      }),
    /boom/
  );
  assert.equal(queries.length, 4);
  assert.ok(queries[3].sql.includes('RELEASE_LOCK'));
});

test('withBookingLock throws 503 if lock cannot be acquired', async () => {
  const busyConnection = {
    async execute() {
      return [[{ lock_acquired: 0 }]];
    }
  };

  await assert.rejects(
    () => withBookingLock(busyConnection, '2026-12-18', async () => 'nope'),
    error => error.statusCode === 503
  );
});

test('maskPatientName protects patient privacy for public boards', () => {
  assert.equal(maskPatientName('Ananya Sharma'), 'Ananya S.');
  assert.equal(maskPatientName('  Kabir   Singh   Joshi '), 'Kabir J.');
  assert.equal(maskPatientName('Meera'), 'Meera');
  assert.equal(maskPatientName(''), 'Patient');
});

test('createApp builds an Express application cleanly', () => {
  const app = createApp();
  assert.equal(typeof app, 'function');
  assert.ok(app.router);
});
