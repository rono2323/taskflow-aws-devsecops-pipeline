/**
 * Task routes – maps HTTP verbs and paths to controller functions.
 * Mounted at /api/tasks in server.js.
 */
const express = require('express');
const controller = require('../controllers/taskController');
const {
  validateTaskBody,
  validateObjectId,
  validateTaskQuery,
} = require('../middleware/validate');

const router = express.Router();

router
  .route('/')
  .get(validateTaskQuery, controller.getTasks)
  .post(validateTaskBody(), controller.createTask);

// Must be declared before '/:id' so "stats" is not treated as an id.
router.get('/stats', controller.getTaskStats);

router
  .route('/:id')
  .get(validateObjectId, controller.getTaskById)
  .put(validateObjectId, validateTaskBody({ partial: true }), controller.updateTask)
  .delete(validateObjectId, controller.deleteTask);

module.exports = router;
