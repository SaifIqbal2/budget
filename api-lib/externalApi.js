import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const TASK_STATUSES = new Set([
  'received',
  'in_progress',
  'completed',
  'payment_drafted',
  'paid',
]);
const PAYMENT_METHODS = new Set(['cash', 'bank', 'other']);
const TASK_FIELDS = 'id, task_number, title, client_name, amount, advance_amount, date_received, due_date, status, payment_method, description';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, status, body) {
  return res.status(status).json(body);
}

export function isValidApiKey(providedKey, configuredKey) {
  if (typeof providedKey !== 'string' || typeof configuredKey !== 'string' || !configuredKey) {
    return false;
  }
  const expected = Buffer.from(configuredKey, 'utf8');
  const provided = Buffer.from(providedKey, 'utf8');
  const comparable = Buffer.alloc(expected.length);
  provided.copy(comparable, 0, 0, expected.length);
  const matches = timingSafeEqual(comparable, expected);
  return matches && provided.length === expected.length;
}

function getEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new ApiError(500, `Server configuration is missing ${name}.`);
  }
  return value;
}

function getSupabaseClient() {
  const supabaseUrl = getEnv('SUPABASE_URL');
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

function getOwnerId() {
  const ownerId = getEnv('BUDGETPRO_USER_ID');
  if (!UUID_PATTERN.test(ownerId)) {
    throw new ApiError(500, 'BUDGETPRO_USER_ID must be a valid Supabase user UUID.');
  }
  return ownerId;
}

export async function runApiHandler(req, res, methods, callback, { needsDatabase = true } = {}) {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (!methods.includes(req.method)) {
    res.setHeader('Allow', [...methods, 'OPTIONS'].join(', '));
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const configuredKey = getEnv('BUDGETPRO_API_KEY');
    const providedKey = req.headers['x-api-key'];
    if (!isValidApiKey(providedKey, configuredKey)) {
      return sendJson(res, 401, { error: 'Unauthorized.' });
    }

    const context = needsDatabase
      ? { supabase: getSupabaseClient(), userId: getOwnerId() }
      : {};
    return await callback(context);
  } catch (error) {
    if (error instanceof ApiError) {
      return sendJson(res, error.status, { error: error.message });
    }
    console.error('BudgetPro external API error:', error?.message || 'Unknown error');
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
}

export function parseJsonBody(req) {
  let body = req.body;
  try {
    if (Buffer.isBuffer(body)) body = body.toString('utf8');
    if (typeof body === 'string') body = JSON.parse(body);
  } catch {
    throw new ApiError(400, 'Request body must contain valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Request body must be a JSON object.');
  }
  return body;
}

function rejectUnknownFields(body, allowedFields) {
  const unknownFields = Object.keys(body).filter((field) => !allowedFields.includes(field));
  if (unknownFields.length > 0) {
    throw new ApiError(400, `Unknown field: ${unknownFields[0]}.`);
  }
}

function validateText(value, field, { required = false, maxLength = 1000 } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new ApiError(400, `${field} is required.`);
    return value;
  }
  if (typeof value !== 'string') {
    throw new ApiError(400, `${field} must be a string.`);
  }
  const normalized = value.trim();
  if (required && !normalized) throw new ApiError(400, `${field} is required.`);
  if (normalized.length > maxLength) {
    throw new ApiError(400, `${field} must be ${maxLength} characters or fewer.`);
  }
  return normalized || (required ? '' : null);
}

function validateAmount(value, field) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 9999999999.99) {
    throw new ApiError(400, `${field} must be a number from 0 to 9999999999.99.`);
  }
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-8) {
    throw new ApiError(400, `${field} may have at most two decimal places.`);
  }
  return value;
}

function validateDate(value, field, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ApiError(400, `${field} is required.`);
    return null;
  }
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    throw new ApiError(400, `${field} must use YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, `${field} must be a valid calendar date.`);
  }
  return value;
}

function normalizeEnum(value, field, allowedValues) {
  if (typeof value !== 'string') {
    throw new ApiError(400, `${field} must be a string.`);
  }
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!allowedValues.has(normalized)) {
    throw new ApiError(400, `Invalid ${field}. Allowed values: ${[...allowedValues].join(', ')}.`);
  }
  return normalized;
}

export function validateCreateTask(body) {
  const allowedFields = [
    'title', 'client', 'amount', 'advance_paid', 'date_received', 'due_date',
    'status', 'payment_method', 'description', 'external_ref',
  ];
  rejectUnknownFields(body, allowedFields);
  const title = validateText(body.title, 'title', { required: true, maxLength: 200 });
  const client = validateText(body.client, 'client', { maxLength: 200 });
  if (body.amount === undefined) throw new ApiError(400, 'amount is required.');

  return {
    title,
    client_name: client,
    amount: validateAmount(body.amount, 'amount'),
    advance_amount: body.advance_paid === undefined ? 0 : validateAmount(body.advance_paid, 'advance_paid'),
    date_received: validateDate(body.date_received, 'date_received') || new Date().toISOString().slice(0, 10),
    due_date: validateDate(body.due_date, 'due_date'),
    status: body.status === undefined ? 'received' : normalizeEnum(body.status, 'status', TASK_STATUSES),
    payment_method: body.payment_method === undefined
      ? 'cash'
      : normalizeEnum(body.payment_method, 'payment_method', PAYMENT_METHODS),
    description: validateText(body.description, 'description', { maxLength: 5000 }),
    external_ref: validateText(body.external_ref, 'external_ref', { maxLength: 255 }),
  };
}

export function validateTaskPatch(body) {
  const allowedFields = ['status', 'amount', 'advance_paid', 'due_date', 'payment_method', 'description'];
  rejectUnknownFields(body, allowedFields);
  if (Object.keys(body).length === 0) throw new ApiError(400, 'Provide at least one field to update.');

  const update = {};
  if (Object.hasOwn(body, 'status')) update.status = normalizeEnum(body.status, 'status', TASK_STATUSES);
  if (Object.hasOwn(body, 'amount')) update.amount = validateAmount(body.amount, 'amount');
  if (Object.hasOwn(body, 'advance_paid')) update.advance_amount = validateAmount(body.advance_paid, 'advance_paid');
  if (Object.hasOwn(body, 'due_date')) update.due_date = validateDate(body.due_date, 'due_date');
  if (Object.hasOwn(body, 'payment_method')) {
    update.payment_method = normalizeEnum(body.payment_method, 'payment_method', PAYMENT_METHODS);
  }
  if (Object.hasOwn(body, 'description')) {
    update.description = validateText(body.description, 'description', { maxLength: 5000 });
  }
  return update;
}

export function getTaskIdentifier(req) {
  const identifier = req.query?.id;
  if (typeof identifier !== 'string' || !identifier.trim()) {
    throw new ApiError(400, 'A task id or task_number is required.');
  }
  return identifier.trim();
}

export async function findTask(supabase, userId, identifier) {
  const column = UUID_PATTERN.test(identifier) ? 'id' : 'task_number';
  const { data, error } = await supabase
    .from('tasks')
    .select(TASK_FIELDS)
    .eq('user_id', userId)
    .eq(column, identifier)
    .maybeSingle();
  if (error) {
    console.error('BudgetPro task lookup failed:', error.code || error.message);
    throw new ApiError(500, 'Could not read the task.');
  }
  if (!data) throw new ApiError(404, 'Task not found.');
  return data;
}

export function formatTask(task) {
  return {
    id: task.id,
    task_number: task.task_number,
    title: task.title,
    client: task.client_name,
    amount: task.amount,
    advance_paid: task.advance_amount,
    date_received: task.date_received,
    due_date: task.due_date,
    status: task.status,
    payment_method: task.payment_method,
    description: task.description,
  };
}

export function reportDatabaseError(operation, error) {
  console.error(`BudgetPro task ${operation} failed:`, error?.code || error?.message || 'Unknown database error');
}
