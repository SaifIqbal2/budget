import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ApiError,
  isValidApiKey,
  parseJsonBody,
  validateCreateTask,
  validateTaskPatch,
} from '../api-lib/externalApi.js';
import healthHandler from '../api/external/health.js';

function createResponse() {
  return {
    headers: {},
    statusCode: null,
    body: null,
    ended: false,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
}

test('API key comparison accepts only exact matches', () => {
  assert.equal(isValidApiKey('secret-key', 'secret-key'), true);
  assert.equal(isValidApiKey('secret-keyx', 'secret-key'), false);
  assert.equal(isValidApiKey('secret-ke', 'secret-key'), false);
  assert.equal(isValidApiKey(undefined, 'secret-key'), false);
});

test('health endpoint rejects missing or invalid keys and allows preflight', async () => {
  const previousKey = process.env.BUDGETPRO_API_KEY;
  process.env.BUDGETPRO_API_KEY = 'test-secret';
  try {
    const unauthorized = createResponse();
    await healthHandler({ method: 'GET', headers: {} }, unauthorized);
    assert.equal(unauthorized.statusCode, 401);
    assert.equal(unauthorized.body.error, 'Unauthorized.');
    assert.equal(unauthorized.headers['Access-Control-Allow-Methods'], 'GET, POST, PATCH, OPTIONS');

    const preflight = createResponse();
    await healthHandler({ method: 'OPTIONS', headers: {} }, preflight);
    assert.equal(preflight.statusCode, 204);
    assert.equal(preflight.ended, true);

    const authorized = createResponse();
    await healthHandler({
      method: 'GET',
      headers: { 'x-api-key': 'test-secret' },
    }, authorized);
    assert.deepEqual(authorized.body, { ok: true, service: 'budgetpro-api' });
  } finally {
    if (previousKey === undefined) delete process.env.BUDGETPRO_API_KEY;
    else process.env.BUDGETPRO_API_KEY = previousKey;
  }
});

test('create validation maps external fields and applies schema-compatible defaults', () => {
  const task = validateCreateTask({
    title: '  Design work ',
    client: ' Client A ',
    amount: 1250.5,
  });

  assert.equal(task.title, 'Design work');
  assert.equal(task.client_name, 'Client A');
  assert.equal(task.advance_amount, 0);
  assert.equal(task.status, 'received');
  assert.equal(task.payment_method, 'cash');
  assert.match(task.date_received, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(task.due_date, null);
});

test('create validation accepts display labels and valid optional fields', () => {
  const task = validateCreateTask({
    title: 'Build a site',
    client: 'Client B',
    amount: 5000,
    advance_paid: 1000,
    date_received: '2026-12-01',
    due_date: '2026-12-30',
    status: 'Payment Drafted',
    payment_method: 'Bank',
    description: 'Initial delivery',
    external_ref: 'lifeos-22',
  });

  assert.equal(task.status, 'payment_drafted');
  assert.equal(task.payment_method, 'bank');
  assert.equal(task.advance_amount, 1000);
  assert.equal(task.external_ref, 'lifeos-22');
});

test('create validation rejects invalid status, amounts, dates and unknown fields', () => {
  const base = { title: 'Task', client: 'Client', amount: 100 };
  assert.throws(() => validateCreateTask({ ...base, status: 'cancelled' }), ApiError);
  assert.throws(() => validateCreateTask({ ...base, amount: -1 }), ApiError);
  assert.throws(() => validateCreateTask({ ...base, due_date: '2026-02-30' }), ApiError);
  assert.throws(() => validateCreateTask({ ...base, user_id: 'other-user' }), ApiError);
});

test('patch validation allows only supported partial updates and supports clearing due date', () => {
  assert.deepEqual(validateTaskPatch({ status: 'In Progress', due_date: null }), {
    status: 'in_progress',
    due_date: null,
  });
  assert.throws(() => validateTaskPatch({}), ApiError);
  assert.throws(() => validateTaskPatch({ title: 'Changed title' }), ApiError);
});

test('JSON body parser rejects malformed and non-object input', () => {
  assert.deepEqual(parseJsonBody({ body: '{"status":"Completed"}' }), { status: 'Completed' });
  assert.throws(() => parseJsonBody({ body: '{invalid' }), ApiError);
  assert.throws(() => parseJsonBody({ body: '[]' }), ApiError);
});
