// Keep the rate limiter out of the way for the test run (config is read at require time)
process.env.RATE_LIMIT_MAX = '10000';

const request = require('supertest');
const app = require('../src/server');
const { connectTestDb, clearDatabase, disconnectTestDb } = require('./dbHelper');

const VALID_TASK = { title: 'Write documentation', description: 'Cover the API', status: 'Pending' };
const UNKNOWN_ID = '64b000000000000000000000';

const createTask = (overrides = {}) =>
  request(app).post('/api/tasks').send({ ...VALID_TASK, ...overrides });

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
afterEach(clearDatabase);

describe('POST /api/tasks (create)', () => {
  it('creates a task and returns 201 with timestamps', async () => {
    const res = await createTask();

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      title: 'Write documentation',
      description: 'Cover the API',
      status: 'Pending',
    });
    expect(res.body.data._id).toBeDefined();
    expect(res.body.data.createdAt).toBeDefined();
    expect(res.body.data.updatedAt).toBeDefined();
  });

  it('defaults the status to Pending and trims the title', async () => {
    const res = await request(app).post('/api/tasks').send({ title: '  Trim me  ' });

    expect(res.status).toBe(201);
    expect(res.body.data.title).toBe('Trim me');
    expect(res.body.data.status).toBe('Pending');
    expect(res.body.data.description).toBe('');
  });

  it('returns 400 when the title is missing', async () => {
    const res = await request(app).post('/api/tasks').send({ description: 'No title here' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.errors).toContain('title is required and must be a non-empty string');
  });

  it('returns 400 for an invalid status value', async () => {
    const res = await createTask({ status: 'Done' });

    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toMatch(/status must be one of/);
  });

  it('returns 400 when the title is longer than 120 characters', async () => {
    const res = await createTask({ title: 'a'.repeat(121) });

    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toMatch(/at most 120 characters/);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Content-Type', 'application/json')
      .send('{"title": ');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Malformed JSON in request body');
  });
});

describe('GET /api/tasks (list)', () => {
  it('returns an empty array when there are no tasks', async () => {
    const res = await request(app).get('/api/tasks');

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
    expect(res.body.data).toEqual([]);
  });

  it('returns tasks newest first', async () => {
    await createTask({ title: 'First' });
    await createTask({ title: 'Second' });

    const res = await request(app).get('/api/tasks');

    expect(res.body.data.map((task) => task.title)).toEqual(['Second', 'First']);
  });

  it('filters tasks by status', async () => {
    await createTask({ title: 'Open item', status: 'Pending' });
    await createTask({ title: 'Done item', status: 'Completed' });

    const completed = await request(app).get('/api/tasks?status=completed');
    const pending = await request(app).get('/api/tasks?status=pending');

    expect(completed.body.data.map((t) => t.title)).toEqual(['Done item']);
    expect(pending.body.data.map((t) => t.title)).toEqual(['Open item']);
  });

  it('searches title and description case-insensitively', async () => {
    await createTask({ title: 'Buy Groceries', description: 'Milk and eggs' });
    await createTask({ title: 'Unrelated', description: 'Nothing here' });

    const byTitle = await request(app).get('/api/tasks?search=grocer');
    const byDescription = await request(app).get('/api/tasks?search=EGGS');
    const noMatch = await request(app).get('/api/tasks?search=zebra');

    expect(byTitle.body.count).toBe(1);
    expect(byDescription.body.count).toBe(1);
    expect(noMatch.body.count).toBe(0);
  });

  it('treats regex characters in the search text as plain text', async () => {
    await createTask({ title: 'Version a.b' });
    await createTask({ title: 'Version axb' });

    const res = await request(app).get('/api/tasks?search=a.b');

    expect(res.body.count).toBe(1);
    expect(res.body.data[0].title).toBe('Version a.b');
  });

  it('respects the limit parameter', async () => {
    await createTask({ title: 'One' });
    await createTask({ title: 'Two' });
    await createTask({ title: 'Three' });

    const res = await request(app).get('/api/tasks?limit=2');

    expect(res.body.count).toBe(2);
  });

  it('returns 400 for an unknown status filter', async () => {
    const res = await request(app).get('/api/tasks?status=archived');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Invalid query parameters');
  });

  it('returns 400 when limit is outside 1-100', async () => {
    const tooSmall = await request(app).get('/api/tasks?limit=0');
    const tooLarge = await request(app).get('/api/tasks?limit=101');

    expect(tooSmall.status).toBe(400);
    expect(tooLarge.status).toBe(400);
  });

  it('rejects object-style search parameters (NoSQL injection guard)', async () => {
    const res = await request(app).get('/api/tasks?search[$ne]=x');

    expect(res.status).toBe(400);
  });
});

describe('GET /api/tasks/stats', () => {
  it('returns total, completed and pending counts', async () => {
    await createTask({ status: 'Pending' });
    await createTask({ status: 'Pending' });
    await createTask({ status: 'Completed' });

    const res = await request(app).get('/api/tasks/stats');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ total: 3, completed: 1, pending: 2 });
  });
});

describe('GET /api/tasks/:id (fetch one)', () => {
  it('returns the requested task', async () => {
    const created = await createTask();
    const res = await request(app).get(`/api/tasks/${created.body.data._id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe(VALID_TASK.title);
  });

  it('returns 404 for a valid id that does not exist', async () => {
    const res = await request(app).get(`/api/tasks/${UNKNOWN_ID}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Task not found');
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).get('/api/tasks/not-a-valid-id');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Invalid task id');
  });
});

describe('PUT /api/tasks/:id (update)', () => {
  it('marks a task as completed', async () => {
    const created = await createTask();
    const res = await request(app)
      .put(`/api/tasks/${created.body.data._id}`)
      .send({ status: 'Completed' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('Completed');
    expect(res.body.data.title).toBe(VALID_TASK.title);
  });

  it('updates the title and description', async () => {
    const created = await createTask();
    const res = await request(app)
      .put(`/api/tasks/${created.body.data._id}`)
      .send({ title: 'Renamed', description: 'New details' });

    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Renamed');
    expect(res.body.data.description).toBe('New details');
  });

  it('keeps createdAt unchanged and does not move updatedAt backwards', async () => {
    const created = await createTask();
    const original = created.body.data;
    const res = await request(app)
      .put(`/api/tasks/${original._id}`)
      .send({ status: 'Completed' });

    expect(res.body.data.createdAt).toBe(original.createdAt);
    expect(new Date(res.body.data.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(original.updatedAt).getTime()
    );
  });

  it('returns 400 when no supported fields are sent', async () => {
    const created = await createTask();
    const res = await request(app).put(`/api/tasks/${created.body.data._id}`).send({});

    expect(res.status).toBe(400);
  });

  it('returns 400 for an invalid status', async () => {
    const created = await createTask();
    const res = await request(app)
      .put(`/api/tasks/${created.body.data._id}`)
      .send({ status: 'Maybe' });

    expect(res.status).toBe(400);
  });

  it('returns 404 for a valid id that does not exist', async () => {
    const res = await request(app).put(`/api/tasks/${UNKNOWN_ID}`).send({ status: 'Completed' });

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).put('/api/tasks/123').send({ status: 'Completed' });

    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('deletes a task with 204 and it can no longer be fetched', async () => {
    const created = await createTask();
    const id = created.body.data._id;

    const res = await request(app).delete(`/api/tasks/${id}`);
    const after = await request(app).get(`/api/tasks/${id}`);

    expect(res.status).toBe(204);
    expect(after.status).toBe(404);
  });

  it('returns 404 for a valid id that does not exist', async () => {
    const res = await request(app).delete(`/api/tasks/${UNKNOWN_ID}`);

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).delete('/api/tasks/bad-id');

    expect(res.status).toBe(400);
  });
});

describe('Unknown routes', () => {
  it('returns a JSON 404 for unknown API paths', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Route not found' });
  });
});
