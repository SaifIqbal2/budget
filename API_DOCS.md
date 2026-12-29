# BudgetPro External API

The API is served by Vercel Functions. Set `BUDGETPRO_BASE_URL` to the deployed
BudgetPro Vercel domain, for example `https://budgetpro.example.com` or
`https://your-project.vercel.app`. This repository does not contain a configured
production domain, so use the domain shown in the Vercel project after deploying.

All API routes are under `${BUDGETPRO_BASE_URL}/api/external`. Every request
except the browser's CORS preflight `OPTIONS` must include:

```http
x-api-key: <BUDGETPRO_API_KEY>
```

Preflight requests are unauthenticated by design; the actual API request still
requires the key. Responses allow `GET`, `POST`, `PATCH`, and `OPTIONS` with
`Content-Type` and `x-api-key` headers.

## Endpoints

| Method | URL | Purpose |
| --- | --- | --- |
| `GET` | `${BUDGETPRO_BASE_URL}/api/external/health` | Authenticated API health check |
| `GET` | `${BUDGETPRO_BASE_URL}/api/external/tasks` | List this BudgetPro user's tasks |
| `POST` | `${BUDGETPRO_BASE_URL}/api/external/tasks` | Create a task |
| `GET` | `${BUDGETPRO_BASE_URL}/api/external/tasks/{id}` | Read a task by UUID or task number |
| `PATCH` | `${BUDGETPRO_BASE_URL}/api/external/tasks/{id}` | Update an allowed task field by UUID or task number |
| `GET` | `${BUDGETPRO_BASE_URL}/api/external/summary` | Read-only finance KPIs, 30-day cash/bank trend, and task status counts |

`{id}` accepts either the task UUID or its `task_number`.

## Task fields and validation

Create accepts `title`, `client`, and numeric `amount`, plus optional
`advance_paid`, `date_received`, `due_date`, `status`, `payment_method`,
`description`, and `external_ref`. The API maps `client` to the UI's
`client_name` database column and `advance_paid` to `advance_amount`.

Defaults are `advance_paid: 0`, `status: "received"`,
`payment_method: "cash"`, and `date_received` set to today's UTC date. Status
values are case-insensitive and accept the display labels or stored values:
`received`, `in_progress`, `completed`, `payment_drafted`, and `paid`.
Payment methods are `cash`, `bank`, and `other`.

PATCH accepts any non-empty subset of `status`, `amount`, `advance_paid`,
`due_date`, `payment_method`, and `description`. Setting `due_date` to `null`
or an empty string clears it. PATCH updates the task record only; it does not
create or modify income-ledger entries.

## Example requests

Set the real deployment host and the same API key configured in Vercel:

```sh
export BUDGETPRO_BASE_URL="https://your-project.vercel.app"
export BUDGETPRO_API_KEY="replace-with-a-long-random-secret"
```

Health check:

```sh
curl "$BUDGETPRO_BASE_URL/api/external/health" \
  -H "x-api-key: $BUDGETPRO_API_KEY"
```

Create a task:

```sh
curl -X POST "$BUDGETPRO_BASE_URL/api/external/tasks" \
  -H "x-api-key: $BUDGETPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Website redesign",
    "client": "Acme Studio",
    "amount": 85000,
    "advance_paid": 20000,
    "due_date": "2026-12-31",
    "status": "Received",
    "payment_method": "Bank",
    "description": "LifeOS-created task",
    "external_ref": "lifeos-task-104"
  }'
```

Update a task by its task number:

```sh
curl -X PATCH "$BUDGETPRO_BASE_URL/api/external/tasks/104" \
  -H "x-api-key: $BUDGETPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"status":"Completed"}'
```

Read a task by UUID:

```sh
curl "$BUDGETPRO_BASE_URL/api/external/tasks/00000000-0000-4000-8000-000000000000" \
  -H "x-api-key: $BUDGETPRO_API_KEY"
```

List tasks:

```sh
curl "$BUDGETPRO_BASE_URL/api/external/tasks" \
  -H "x-api-key: $BUDGETPRO_API_KEY"
```

Read finance summary:

```sh
curl "$BUDGETPRO_BASE_URL/api/external/summary" \
  -H "x-api-key: $BUDGETPRO_API_KEY"
```

The summary response includes `total_balance`, `cash_balance`, `bank_balance`,
`monthly_income`, `monthly_expenses`, `task_status_counts`, and a 30-point
`balance_trend` array with daily `date`, `cash_balance`, and `bank_balance`.

## Deployment configuration

Add these server-side environment variables in **Vercel → Project → Settings →
Environment Variables** for each deployment environment:

| Variable | Required | Notes |
| --- | --- | --- |
| `BUDGETPRO_API_KEY` | Yes | Generate a long random secret; share it only with the LifeOS backend. |
| `SUPABASE_URL` | Yes | Supabase project URL, e.g. `https://<project-ref>.supabase.co`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service-role secret. Never use a `VITE_` prefix or send it to LifeOS. |
| `BUDGETPRO_USER_ID` | Yes | UUID of the BudgetPro owner in Supabase Auth; all API task reads/writes are scoped to this user. |

The Vite frontend still uses `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`; those are separate from the server-only API key and
service-role key.

Before deploying, run the **External API support** SQL section in
`supabase_schema.sql` in the Supabase SQL Editor (or apply the complete schema
on a new project). It renames legacy `freelancer_name` to `client_name` only
when the UI-compatible column is absent, adds `external_ref`, initializes a
non-repeating task-number sequence from existing numeric task numbers, and
grants the number-generation RPC only to `service_role`.

Local Vite alone does not run Vercel Functions. Use `vercel dev` for local API
testing after setting the server-side variables in a local environment file
that is not committed.

## Responses and errors

- Health: `200 {"ok":true,"service":"budgetpro-api"}`
- Create: `201 {"success":true,"id":"...","task_number":"...","status":"received"}`
- Update: `200 {"success":true,"id":"...","task_number":"...","status":"completed"}`
- Read: task fields `id`, `task_number`, `title`, `client`, `amount`,
  `advance_paid`, `date_received`, `due_date`, `status`, `payment_method`, and
  `description`.
- Errors return JSON `{ "error": "..." }`: `400` invalid input, `401` missing
  or invalid API key, `404` task not found, and `500` server/database
  configuration or unexpected errors. Unsupported methods return `405`.
