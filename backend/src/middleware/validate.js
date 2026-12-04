/**
 * Input validation for the task API.
 *  - validateTaskInput: pure function that checks and normalises a request body.
 *  - validateTaskBody / validateTaskQuery / validateObjectId: Express middleware wrappers.
 * Only whitelisted fields (title, description, status) are ever copied forward,
 * which prevents clients from setting fields such as createdAt or _id.
 */
const { TASK_STATUSES } = require('../models/Task');
const { ApiError } = require('./errorHandler');

const LIMITS = Object.freeze({
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 1000,
  SEARCH_MAX: 100,
  LIST_MAX: 100,
});

const STATUS_FILTERS = Object.freeze(['all', 'pending', 'completed']);
const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasField = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined;

/**
 * Validate a task payload.
 * @param {*} body - The request body.
 * @param {{partial?: boolean}} [options] - partial=true for updates (fields are optional).
 * @returns {{errors: string[], value: object}} Validation errors and the cleaned values.
 */
function validateTaskInput(body, { partial = false } = {}) {
  const errors = [];
  const value = {};

  if (!isPlainObject(body)) {
    return { errors: ['Request body must be a JSON object'], value };
  }

  if (!partial || hasField(body, 'title')) {
    if (typeof body.title !== 'string' || body.title.trim() === '') {
      errors.push('title is required and must be a non-empty string');
    } else if (body.title.trim().length > LIMITS.TITLE_MAX) {
      errors.push(`title must be at most ${LIMITS.TITLE_MAX} characters`);
    } else {
      value.title = body.title.trim();
    }
  }

  if (hasField(body, 'description')) {
    if (typeof body.description !== 'string') {
      errors.push('description must be a string');
    } else if (body.description.trim().length > LIMITS.DESCRIPTION_MAX) {
      errors.push(`description must be at most ${LIMITS.DESCRIPTION_MAX} characters`);
    } else {
      value.description = body.description.trim();
    }
  }

  if (hasField(body, 'status')) {
    if (!TASK_STATUSES.includes(body.status)) {
      errors.push(`status must be one of: ${TASK_STATUSES.join(', ')}`);
    } else {
      value.status = body.status;
    }
  }

  if (partial && errors.length === 0 && Object.keys(value).length === 0) {
    errors.push('At least one of title, description or status must be provided');
  }

  return { errors, value };
}

/** Middleware: validate req.body and store the cleaned data in req.validatedBody. */
const validateTaskBody = (options = {}) => (req, res, next) => {
  const { errors, value } = validateTaskInput(req.body, options);
  if (errors.length > 0) {
    return next(new ApiError(400, 'Validation failed', errors));
  }
  req.validatedBody = value;
  return next();
};

/** Middleware: make sure req.params.id is a valid MongoDB ObjectId. */
const validateObjectId = (req, res, next) => {
  if (!OBJECT_ID_PATTERN.test(req.params.id)) {
    return next(new ApiError(400, 'Invalid task id'));
  }
  return next();
};

/**
 * Middleware: validate list query parameters (status, search, limit).
 * Array or object values are rejected, which blocks NoSQL operator injection
 * such as ?search[$ne]=x.
 */
const validateTaskQuery = (req, res, next) => {
  const errors = [];
  const rawStatus = req.query.status ?? 'all';
  const rawSearch = req.query.search ?? '';
  const rawLimit = req.query.limit ?? String(LIMITS.LIST_MAX);

  if (typeof rawStatus !== 'string' || !STATUS_FILTERS.includes(rawStatus)) {
    errors.push(`status must be one of: ${STATUS_FILTERS.join(', ')}`);
  }
  if (typeof rawSearch !== 'string' || rawSearch.trim().length > LIMITS.SEARCH_MAX) {
    errors.push(`search must be a string of at most ${LIMITS.SEARCH_MAX} characters`);
  }
  const limit = Number(rawLimit);
  if (typeof rawLimit !== 'string' || !Number.isInteger(limit) || limit < 1 || limit > LIMITS.LIST_MAX) {
    errors.push(`limit must be an integer between 1 and ${LIMITS.LIST_MAX}`);
  }

  if (errors.length > 0) {
    return next(new ApiError(400, 'Invalid query parameters', errors));
  }

  req.validatedQuery = {
    status: rawStatus,
    search: rawSearch.trim(),
    limit,
  };
  return next();
};

module.exports = {
  LIMITS,
  validateTaskInput,
  validateTaskBody,
  validateObjectId,
  validateTaskQuery,
};
