/**
 * TaskFlow frontend – plain JavaScript (no frameworks).
 *
 * Responsibilities:
 *  - Call the REST API (/api/tasks) with fetch().
 *  - Render the dashboard stats, recent tasks and the full task list.
 *  - Handle search, status filter, add/edit modal, status toggle and delete.
 *
 * All user-supplied text is escaped before it is placed into HTML (see escapeHtml).
 */
(() => {
  'use strict';

  // Same-origin API. If the frontend is hosted separately, change this to the backend URL,
  // e.g. 'http://localhost:5000/api/tasks', and allow the origin via CORS_ORIGIN.
  const API_BASE = '/api/tasks';
  const SEARCH_DEBOUNCE_MS = 300;
  const TITLE_MAX = 120;
  const DESCRIPTION_MAX = 1000;
  const VIEW_TITLES = { dashboard: 'Dashboard', tasks: 'All Tasks' };

  const state = {
    editingId: null,
    filters: { search: '', status: 'all' },
  };

  // Lookup of rendered tasks by id, used by the edit and delete buttons
  const tasksById = new Map();
  let listRequestId = 0;
  let searchTimer = null;

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  /* ------------------------------------------------------------------
   * Utilities
   * ------------------------------------------------------------------ */

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[char]));
  }

  function formatDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message; // textContent is safe against HTML injection
    $('#toastContainer').appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  /* ------------------------------------------------------------------
   * API client
   * ------------------------------------------------------------------ */

  /**
   * Call the TaskFlow API.
   * Resolves with the response's `data` field (or null for 204 No Content).
   * Rejects with an Error whose `details` holds validation messages, if any.
   */
  async function api(path = '', options = {}) {
    const request = {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    };
    if (request.body !== undefined && typeof request.body !== 'string') {
      request.body = JSON.stringify(request.body);
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, request);
    } catch (networkError) {
      throw new Error('Cannot reach the server. Please check that the backend is running.');
    }

    if (response.status === 204) return null;

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.message || `Request failed (${response.status})`);
      error.details = payload.errors || [];
      throw error;
    }
    return payload.data;
  }

  /* ------------------------------------------------------------------
   * Rendering
   * ------------------------------------------------------------------ */

  function taskItemTemplate(task) {
    const completed = task.status === 'Completed';
    return `
      <article class="task-item ${completed ? 'is-completed' : ''}" data-id="${escapeHtml(task._id)}">
        <label class="task-check">
          <input type="checkbox" data-action="toggle" ${completed ? 'checked' : ''}
                 aria-label="Mark “${escapeHtml(task.title)}” as ${completed ? 'pending' : 'completed'}" />
        </label>
        <div class="task-body">
          <h3 class="task-title">${escapeHtml(task.title)}</h3>
          ${task.description ? `<p class="task-desc">${escapeHtml(task.description)}</p>` : ''}
          <div class="task-meta">
            <span class="badge ${completed ? 'badge-completed' : 'badge-pending'}">${completed ? 'Completed' : 'Pending'}</span>
            <span>Created: ${escapeHtml(formatDate(task.createdAt))}</span>
            <span>Updated: ${escapeHtml(formatDate(task.updatedAt))}</span>
          </div>
        </div>
        <div class="task-actions">
          <button class="icon-btn" type="button" data-action="edit">Edit</button>
          <button class="icon-btn danger" type="button" data-action="delete">Delete</button>
        </div>
      </article>`;
  }

  function renderTaskList(container, tasks, emptyMessage) {
    tasks.forEach((task) => tasksById.set(task._id, task));
    if (tasks.length === 0) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
      return;
    }
    container.innerHTML = tasks.map(taskItemTemplate).join('');
  }

  function renderListError(container, message) {
    container.innerHTML = `<div class="error-state">${escapeHtml(message)}</div>`;
  }

  function emptyMessageForFilters() {
    const filtered = state.filters.search || state.filters.status !== 'all';
    return filtered
      ? 'No tasks match your search or filter.'
      : 'No tasks yet. Click “+ New Task” to create your first one.';
  }

  /* ------------------------------------------------------------------
   * Data loading
   * ------------------------------------------------------------------ */

  async function loadStats() {
    try {
      const stats = await api('/stats');
      $('#statTotal').textContent = stats.total;
      $('#statCompleted').textContent = stats.completed;
      $('#statPending').textContent = stats.pending;
    } catch (error) {
      ['#statTotal', '#statCompleted', '#statPending'].forEach((sel) => {
        $(sel).textContent = '—';
      });
    }
  }

  async function loadRecentTasks() {
    try {
      const tasks = await api('?limit=5');
      renderTaskList($('#recentTasks'), tasks, 'No tasks yet. Add one to get started.');
    } catch (error) {
      renderListError($('#recentTasks'), error.message);
    }
  }

  async function loadAllTasks() {
    // Ignore stale responses when the user types quickly
    const requestId = ++listRequestId;
    const params = new URLSearchParams();
    if (state.filters.search) params.set('search', state.filters.search);
    if (state.filters.status !== 'all') params.set('status', state.filters.status);
    const query = params.toString();

    try {
      const tasks = await api(query ? `?${query}` : '');
      if (requestId !== listRequestId) return;
      renderTaskList($('#allTasks'), tasks, emptyMessageForFilters());
    } catch (error) {
      if (requestId !== listRequestId) return;
      renderListError($('#allTasks'), error.message);
    }
  }

  async function refreshAll() {
    await Promise.all([loadStats(), loadRecentTasks(), loadAllTasks()]);
  }

  /* ------------------------------------------------------------------
   * Navigation
   * ------------------------------------------------------------------ */

  function toggleSidebar(open) {
    $('#appLayout').classList.toggle('sidebar-open', open);
  }

  function showView(name) {
    $$('.view').forEach((view) => view.classList.toggle('active', view.id === `view-${name}`));
    $$('.nav-link').forEach((link) => link.classList.toggle('active', link.dataset.view === name));
    $('#pageTitle').textContent = VIEW_TITLES[name] || VIEW_TITLES.dashboard;
    toggleSidebar(false);
    if (name === 'tasks') loadAllTasks();
    if (name === 'dashboard') refreshAll();
  }

  /* ------------------------------------------------------------------
   * Add / edit modal
   * ------------------------------------------------------------------ */

  function clearFormErrors() {
    $('#titleError').textContent = '';
    $('#descriptionError').textContent = '';
  }

  function openTaskModal(task = null) {
    state.editingId = task ? task._id : null;
    $('#modalTitle').textContent = task ? 'Edit Task' : 'Add Task';
    $('#saveTaskBtn').textContent = task ? 'Save changes' : 'Create task';

    $('#taskForm').reset();
    clearFormErrors();
    $('#taskTitle').value = task ? task.title : '';
    $('#taskDescription').value = task ? task.description || '' : '';
    $('#taskStatus').value = task ? task.status : 'Pending';

    $('#taskModal').hidden = false;
    $('#taskTitle').focus();
  }

  function closeTaskModal() {
    $('#taskModal').hidden = true;
    state.editingId = null;
  }

  function validateForm(values) {
    const errors = {};
    if (!values.title) {
      errors.title = 'Title is required.';
    } else if (values.title.length > TITLE_MAX) {
      errors.title = `Title must be at most ${TITLE_MAX} characters.`;
    }
    if (values.description.length > DESCRIPTION_MAX) {
      errors.description = `Description must be at most ${DESCRIPTION_MAX} characters.`;
    }
    return errors;
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    clearFormErrors();

    const values = {
      title: $('#taskTitle').value.trim(),
      description: $('#taskDescription').value.trim(),
      status: $('#taskStatus').value,
    };

    const errors = validateForm(values);
    if (Object.keys(errors).length > 0) {
      $('#titleError').textContent = errors.title || '';
      $('#descriptionError').textContent = errors.description || '';
      return;
    }

    const saveButton = $('#saveTaskBtn');
    saveButton.disabled = true;
    try {
      if (state.editingId) {
        await api(`/${state.editingId}`, { method: 'PUT', body: values });
        showToast('Task updated');
      } else {
        await api('', { method: 'POST', body: values });
        showToast('Task created');
      }
      closeTaskModal();
      await refreshAll();
    } catch (error) {
      const message = error.details && error.details.length ? error.details.join('. ') : error.message;
      showToast(message, 'error');
    } finally {
      saveButton.disabled = false;
    }
  }

  /* ------------------------------------------------------------------
   * Task actions (status toggle, delete)
   * ------------------------------------------------------------------ */

  async function setTaskStatus(id, completed) {
    try {
      await api(`/${id}`, {
        method: 'PUT',
        body: { status: completed ? 'Completed' : 'Pending' },
      });
      showToast(completed ? 'Task completed' : 'Task marked as pending');
    } catch (error) {
      showToast(error.message, 'error');
    }
    await refreshAll(); // also resets the checkbox if the update failed
  }

  async function deleteTask(id) {
    const task = tasksById.get(id);
    const label = task ? `“${task.title}”` : 'this task';
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;

    try {
      await api(`/${id}`, { method: 'DELETE' });
      tasksById.delete(id);
      showToast('Task deleted');
    } catch (error) {
      showToast(error.message, 'error');
    }
    await refreshAll();
  }

  function handleListClick(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const item = button.closest('.task-item');
    const id = item ? item.dataset.id : null;
    if (!id) return;

    if (button.dataset.action === 'edit') {
      openTaskModal(tasksById.get(id));
    } else if (button.dataset.action === 'delete') {
      deleteTask(id);
    }
  }

  function handleListChange(event) {
    if (!event.target.matches('input[data-action="toggle"]')) return;
    const id = event.target.closest('.task-item').dataset.id;
    setTaskStatus(id, event.target.checked);
  }

  /* ------------------------------------------------------------------
   * Initialisation
   * ------------------------------------------------------------------ */

  function init() {
    $$('.nav-link').forEach((link) =>
      link.addEventListener('click', () => showView(link.dataset.view))
    );
    $$('[data-view-link]').forEach((link) =>
      link.addEventListener('click', () => showView(link.dataset.viewLink))
    );
    $$('[data-open-add]').forEach((button) =>
      button.addEventListener('click', () => openTaskModal())
    );
    $$('[data-close-modal]').forEach((element) =>
      element.addEventListener('click', closeTaskModal)
    );

    $('#taskForm').addEventListener('submit', handleFormSubmit);

    $('#searchInput').addEventListener('input', (event) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.filters.search = event.target.value.trim();
        loadAllTasks();
      }, SEARCH_DEBOUNCE_MS);
    });

    $('#statusFilter').addEventListener('change', (event) => {
      state.filters.status = event.target.value;
      loadAllTasks();
    });

    [$('#recentTasks'), $('#allTasks')].forEach((container) => {
      container.addEventListener('click', handleListClick);
      container.addEventListener('change', handleListChange);
    });

    $('#menuToggle').addEventListener('click', () => {
      toggleSidebar(!$('#appLayout').classList.contains('sidebar-open'));
    });
    $('#sidebarOverlay').addEventListener('click', () => toggleSidebar(false));

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!$('#taskModal').hidden) closeTaskModal();
      toggleSidebar(false);
    });

    showView('dashboard');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
