// Unit tests for pure validation logic and middleware – no database or HTTP server needed.
const {
  validateTaskInput,
  validateObjectId,
  validateTaskQuery,
  LIMITS,
} = require('../src/middleware/validate');
const { ApiError, errorHandler } = require('../src/middleware/errorHandler');

const mockResponse = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.headersSent = false;
  return res;
};

describe('validateTaskInput', () => {
  it('accepts a valid payload and trims strings', () => {
    const { errors, value } = validateTaskInput({
      title: '  Plan sprint  ',
      description: ' Details ',
      status: 'Completed',
    });

    expect(errors).toEqual([]);
    expect(value).toEqual({ title: 'Plan sprint', description: 'Details', status: 'Completed' });
  });

  it('requires a title when creating', () => {
    const { errors } = validateTaskInput({ description: 'no title' });

    expect(errors).toContain('title is required and must be a non-empty string');
  });

  it.each([null, ['array'], 'a string', 42])('rejects a non-object body: %p', (body) => {
    const { errors } = validateTaskInput(body);

    expect(errors).toEqual(['Request body must be a JSON object']);
  });

  it('rejects a non-string title', () => {
    const { errors } = validateTaskInput({ title: 123 });

    expect(errors).toHaveLength(1);
  });

  it('rejects a description longer than the limit', () => {
    const { errors } = validateTaskInput({
      title: 'Ok',
      description: 'x'.repeat(LIMITS.DESCRIPTION_MAX + 1),
    });

    expect(errors[0]).toMatch(/description must be at most 1000 characters/);
  });

  it('allows a partial update with a single field', () => {
    const { errors, value } = validateTaskInput({ status: 'Pending' }, { partial: true });

    expect(errors).toEqual([]);
    expect(value).toEqual({ status: 'Pending' });
  });

  it('rejects a partial update that contains no supported fields', () => {
    const { errors } = validateTaskInput({ owner: 'admin' }, { partial: true });

    expect(errors).toEqual(['At least one of title, description or status must be provided']);
  });

  it('drops fields that are not whitelisted', () => {
    const { value } = validateTaskInput({ title: 'Keep', _id: 'abc', createdAt: '2000-01-01' });

    expect(value).toEqual({ title: 'Keep' });
  });
});

describe('validateObjectId middleware', () => {
  it('passes a valid 24-character hex id to next()', () => {
    const next = jest.fn();
    validateObjectId({ params: { id: '64b000000000000000000001' } }, {}, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('forwards a 400 ApiError for a malformed id', () => {
    const next = jest.fn();
    validateObjectId({ params: { id: 'nope' } }, {}, next);

    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ApiError);
    expect(error.statusCode).toBe(400);
  });
});

describe('validateTaskQuery middleware', () => {
  it('applies defaults when no query parameters are given', () => {
    const req = { query: {} };
    const next = jest.fn();
    validateTaskQuery(req, {}, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.validatedQuery).toEqual({ status: 'all', search: '', limit: LIMITS.LIST_MAX });
  });

  it('rejects array-valued search parameters', () => {
    const next = jest.fn();
    validateTaskQuery({ query: { search: ['a', 'b'] } }, {}, next);

    const error = next.mock.calls[0][0];
    expect(error.statusCode).toBe(400);
  });
});

describe('errorHandler', () => {
  const req = {};
  const next = jest.fn();

  it('returns the message of a deliberate ApiError', () => {
    const res = mockResponse();
    errorHandler(new ApiError(404, 'Task not found'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Task not found' });
  });

  it('hides the details of unexpected errors', () => {
    const res = mockResponse();
    errorHandler(new Error('connection string secret leaked'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Internal server error' });
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('secret');
  });

  it('maps malformed JSON to a 400 response', () => {
    const res = mockResponse();
    const err = Object.assign(new SyntaxError('Unexpected token'), {
      type: 'entity.parse.failed',
      statusCode: 400,
    });
    errorHandler(err, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Malformed JSON in request body',
    });
  });
});
