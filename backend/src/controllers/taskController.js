/**
 * Task controller – contains the business logic for each REST endpoint.
 * Routes call these functions after validation middleware has run.
 */
const { Task } = require('../models/Task');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');

const STATUS_FILTER_MAP = { pending: 'Pending', completed: 'Completed' };

/** Escape regex special characters so user search text is matched literally. */
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** GET /api/tasks – list tasks with optional search, status filter and limit. */
const getTasks = asyncHandler(async (req, res) => {
  const { status, search, limit } = req.validatedQuery;
  const filter = {};

  if (status !== 'all') {
    filter.status = STATUS_FILTER_MAP[status];
  }
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: pattern }, { description: pattern }];
  }

  const tasks = await Task.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();

  res.json({ success: true, count: tasks.length, data: tasks });
});

/** GET /api/tasks/stats – total, completed and pending counts across all tasks. */
const getTaskStats = asyncHandler(async (req, res) => {
  const [total, completed, pending] = await Promise.all([
    Task.countDocuments({}),
    Task.countDocuments({ status: 'Completed' }),
    Task.countDocuments({ status: 'Pending' }),
  ]);

  res.json({ success: true, data: { total, completed, pending } });
});

/** GET /api/tasks/:id – fetch one task. */
const getTaskById = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id).lean();
  if (!task) {
    throw new ApiError(404, 'Task not found');
  }
  res.json({ success: true, data: task });
});

/** POST /api/tasks – create a task. */
const createTask = asyncHandler(async (req, res) => {
  const task = await Task.create(req.validatedBody);
  res.status(201).json({ success: true, message: 'Task created', data: task });
});

/** PUT /api/tasks/:id – update any of title, description, status (partial update). */
const updateTask = asyncHandler(async (req, res) => {
  const task = await Task.findByIdAndUpdate(req.params.id, req.validatedBody, {
    new: true,
    runValidators: true,
  });
  if (!task) {
    throw new ApiError(404, 'Task not found');
  }
  res.json({ success: true, message: 'Task updated', data: task });
});

/** DELETE /api/tasks/:id – delete a task. Responds 204 No Content on success. */
const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findByIdAndDelete(req.params.id);
  if (!task) {
    throw new ApiError(404, 'Task not found');
  }
  res.status(204).end();
});

module.exports = {
  getTasks,
  getTaskStats,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
};
