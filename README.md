# TaskFlow

TaskFlow is a lightweight task management web application. It provides a modern, responsive dashboard for creating, viewing, editing, completing, searching and deleting tasks, backed by a REST API and MongoDB.

It is intentionally simple: plain HTML, CSS and JavaScript on the frontend, and Express.js with Mongoose on the backend.

## Features

- **Add, view, edit and delete tasks** from a modal form.
- **Mark tasks as completed** (or back to pending) with a checkbox.
- **Dashboard statistics**: total, completed and pending task counts.
- **Recent tasks** overview on the dashboard.
- **Search** by title or description (case-insensitive).
- **Filter** by status: all, pending or completed.
- Each task stores a **title**, **description**, **status** (`Pending` / `Completed`), **creation date** and **updated date**.
- **Responsive layout**: a sidebar on desktop, and a slide-out menu on tablets and phones.

## Technologies Used

| Layer      | Technology                                   |
|------------|----------------------------------------------|
| Frontend   | HTML5, CSS3, vanilla JavaScript (ES2020)     |
| Backend    | Node.js, Express.js                          |
| Database   | MongoDB with Mongoose ODM                    |
| API        | REST (JSON)                                  |
| Security   | dotenv, Helmet, express-rate-limit, CORS     |
| Testing    | Jest, Supertest, mongodb-memory-server       |

## Project Structure

```
taskflow/
├── frontend/
│   ├── index.html          # Page structure: sidebar, dashboard, task list, modal
│   ├── css/style.css       # Styles and responsive breakpoints
│   └── js/app.js           # Frontend logic: API calls, rendering, search, filters
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── index.js    # Reads environment variables into one config object
│   │   │   └── db.js       # Connects to MongoDB with Mongoose
│   │   ├── controllers/
│   │   │   └── taskController.js  # Business logic for each endpoint
│   │   ├── models/
│   │   │   └── Task.js     # Mongoose schema for tasks
│   │   ├── routes/
│   │   │   └── taskRoutes.js      # URL paths mapped to controllers
│   │   ├── middleware/
│   │   │   ├── validate.js        # Input validation for bodies, ids and query strings
│   │   │   └── errorHandler.js    # ApiError, async wrapper, 404 and error responses
│   │   └── server.js       # Express app setup, security middleware, start-up
│   ├── tests/              # Jest + Supertest API and unit tests
│   ├── package.json
│   └── .env.example        # Template for environment variables
├── .gitignore
└── README.md
```

## Prerequisites

- **Node.js 18 or newer** (includes npm): <https://nodejs.org>
- **MongoDB 6 or newer**, either:
  - installed locally (MongoDB Community Server), or
  - a free cluster on MongoDB Atlas.

## Local Installation

1. **Open the backend folder**

   ```bash
   cd taskflow/backend
   ```

2. **Create your environment file**

   ```bash
   cp .env.example .env        # Windows PowerShell: copy .env.example .env
   ```

3. **Edit `backend/.env`** and set `MONGODB_URI` (see [MongoDB connection](#mongodb-connection-instructions)).

4. **Install dependencies**

   ```bash
   npm install
   ```

5. **Start the server** (serves both the API and the frontend)

   ```bash
   npm start
   ```

   For automatic restarts while you edit backend code, use `npm run dev`.

6. **Open the application** at <http://localhost:5000>.

7. **Check the health endpoint** at <http://localhost:5000/health>. It returns `"status": "ok"` when the database is connected.

## Environment Variable Configuration

All configuration is read from environment variables. Nothing is hardcoded, and `backend/.env` is ignored by Git.

| Variable               | Required | Default                      | Purpose                                                         |
|------------------------|----------|------------------------------|-----------------------------------------------------------------|
| `NODE_ENV`             | No       | `development`                | `development`, `production` or `test`                           |
| `PORT`                 | No       | `5000`                       | Port the server listens on                                      |
| `MONGODB_URI`          | **Yes**  | –                            | MongoDB connection string                                       |
| `CORS_ORIGIN`          | No       | empty (same origin only)     | Comma-separated origins allowed to call the API from a browser  |
| `RATE_LIMIT_WINDOW_MS` | No       | `900000` (15 minutes)        | Length of the rate-limit window                                 |
| `RATE_LIMIT_MAX`       | No       | `100`                        | Maximum API requests per IP within the window                   |
| `TEST_MONGODB_URI`     | No       | in-memory MongoDB            | Database used by the tests (see [Testing](#testing-instructions)) |

## How to Start the Frontend and Backend

**Default (recommended):** the backend serves the frontend, so one command starts everything.

```bash
cd backend
npm start
# open http://localhost:5000
```

**Frontend on a separate origin (optional):**

1. Start the backend as above.
2. In `backend/.env`, set `CORS_ORIGIN=http://localhost:3000`.
3. In `frontend/js/app.js`, change `API_BASE` to `'http://localhost:5000/api/tasks'`.
4. Serve the frontend folder from any static server, for example:

   ```bash
   cd frontend
   npx serve -l 3000
   # open http://localhost:3000
   ```

## MongoDB Connection Instructions

### Option A: Local MongoDB

1. Install MongoDB Community Server and start the `mongod` service.
2. Use this value in `backend/.env`:

   ```
   MONGODB_URI=mongodb://127.0.0.1:27017/taskflow
   ```

   The database `taskflow` is created automatically the first time data is written.

### Option B: MongoDB Atlas (cloud)

1. Create a free cluster at <https://www.mongodb.com/cloud/atlas>.
2. Create a database user under **Database Access**.
3. Under **Network Access**, allow your IP address.
4. Click **Connect → Drivers** and copy the connection string. It looks like this:

   ```
   mongodb+srv://<username>:<password>@<cluster-host>/taskflow?retryWrites=true&w=majority
   ```

5. Replace `<username>` and `<password>` and paste the string into `MONGODB_URI` in `backend/.env`. If the password contains special characters, URL-encode it.

Never commit real credentials. Keep them only in your local `.env` file or your deployment environment.

## API Endpoint Documentation

Base URL: `http://localhost:5000/api/tasks`

### Task object

```json
{
  "_id": "66f0c9a1e4b0a1b2c3d4e5f6",
  "title": "Write project report",
  "description": "Summarise the sprint results",
  "status": "Pending",
  "createdAt": "2026-12-04T05:20:00.000Z",
  "updatedAt": "2026-12-04T05:20:00.000Z"
}
```

| Field         | Type   | Rules                                                              |
|---------------|--------|--------------------------------------------------------------------|
| `title`       | string | Required on create, 1–120 characters, trimmed                      |
| `description` | string | Optional, up to 1000 characters, trimmed (defaults to `""`)        |
| `status`      | string | `Pending` (default) or `Completed`                                 |
| `createdAt`   | date   | Set by the server                                                  |
| `updatedAt`   | date   | Set by the server on every update                                  |

### Endpoints

| Method   | Path                  | Description                                  | Success  | Errors                    |
|----------|-----------------------|----------------------------------------------|----------|---------------------------|
| `GET`    | `/health`             | Application and database health              | `200`    | `503` database unavailable |
| `GET`    | `/api/tasks`          | List tasks (newest first)                    | `200`    | `400` invalid query        |
| `GET`    | `/api/tasks/stats`    | Total, completed and pending counts          | `200`    | –                          |
| `GET`    | `/api/tasks/:id`      | Get one task                                 | `200`    | `400` bad id, `404` not found |
| `POST`   | `/api/tasks`          | Create a task                                | `201`    | `400` validation           |
| `PUT`    | `/api/tasks/:id`      | Update a task (partial update allowed)       | `200`    | `400` validation, `404`    |
| `DELETE` | `/api/tasks/:id`      | Delete a task                                | `204`    | `400` bad id, `404`        |

### Query parameters for `GET /api/tasks`

| Parameter | Example          | Description                                                  |
|-----------|------------------|--------------------------------------------------------------|
| `search`  | `?search=report` | Case-insensitive match on title or description (max 100 chars) |
| `status`  | `?status=pending`| `all` (default), `pending` or `completed`                    |
| `limit`   | `?limit=5`       | Number of results, 1–100 (default 100)                       |

### Examples

Create a task:

```bash
curl -X POST http://localhost:5000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Write project report","description":"Summarise the sprint"}'
```

Mark it as completed:

```bash
curl -X PUT http://localhost:5000/api/tasks/<id> \
  -H "Content-Type: application/json" \
  -d '{"status":"Completed"}'
```

Search and filter:

```bash
curl "http://localhost:5000/api/tasks?search=report&status=pending"
```

Delete:

```bash
curl -X DELETE http://localhost:5000/api/tasks/<id>
```

### Error format

Every error uses the same shape:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": ["title is required and must be a non-empty string"]
}
```

`errors` appears only for validation problems. Internal server errors always return `"message": "Internal server error"`, and details are logged on the server only.

## Testing Instructions

The tests use Jest and Supertest. They cover:

- creating, fetching, listing, searching, filtering, updating and deleting tasks;
- invalid input (missing fields, bad values, malformed JSON, bad ids, bad query parameters);
- the health endpoint;
- validation and error-handling units.

Run them from the `backend` folder:

```bash
npm test
```

By default, the tests start a temporary in-memory MongoDB with `mongodb-memory-server`. The first run downloads a MongoDB binary, so it can take a minute and needs internet access.

To use a MongoDB instance you already run, set `TEST_MONGODB_URI` in `backend/.env` to a **dedicated test database**, for example `mongodb://127.0.0.1:27017/taskflow_test`. The tests clear all collections in that database after each test, so never point this at your real data.

## Security Features

- **Helmet** sets secure HTTP headers.
- **Rate limiting** protects `/api` routes (configurable with `RATE_LIMIT_*`).
- **CORS** allows only the origins listed in `CORS_ORIGIN`.
- **Input validation** checks types, lengths and allowed values, and only whitelisted fields are saved. Object-style query values are rejected to prevent NoSQL injection.
- **Regex escaping** makes search text match literally.
- **Body size limit** (10 kB) guards against oversized payloads.
- **Safe errors**: stack traces and database messages are never sent to clients.
- **No hardcoded secrets**: all configuration comes from environment variables.

> TaskFlow does not include user accounts or authentication. All tasks are shared by anyone who can reach the API. Add authentication before using it with sensitive data.

## Screenshots

_Screenshots will be added here. Suggested captures:_

1. _Dashboard with statistics cards and recent tasks_
2. _All Tasks view with search and status filter_
3. _Add / Edit task modal_
4. _Mobile layout with the slide-out navigation_
#   t a s k f l o w - a w s - d e v s e c o p s - p i p e l i n e  
 