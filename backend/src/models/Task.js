/**
 * Task model – defines the shape of a task document stored in MongoDB.
 * Mongoose adds `createdAt` (creation date) and `updatedAt` (last update date) automatically.
 */
const mongoose = require('mongoose');

const TASK_STATUSES = Object.freeze(['Pending', 'Completed']);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [1, 'Title must not be empty'],
      maxlength: [120, 'Title must be at most 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description must be at most 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: TASK_STATUSES,
        message: `Status must be one of: ${TASK_STATUSES.join(', ')}`,
      },
      default: 'Pending',
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt
    versionKey: false, // hides Mongoose's internal __v field
  }
);

taskSchema.index({ status: 1 });
taskSchema.index({ createdAt: -1 });

const Task = mongoose.model('Task', taskSchema);

module.exports = { Task, TASK_STATUSES };
