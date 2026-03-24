# Repository Guidelines

## Project Structure & Module Organization
This repository is a small monorepo for a BabelDOC-based PDF translation site.

- `apps/web`: Next.js frontend (`app/` routes, `components/`, `lib/` helpers, `public/` assets).
- `apps/api`: FastAPI API and Celery worker (`app/routers`, `app/services`, `app/main.py`).
- `BabelDOC`: vendored upstream dependency used by the worker and API.
- `storage/`: runtime upload/output files mounted into containers.
- `infra/`: deployment-related assets.
- `apps/web/runtime-patch/`: patched runtime files currently mounted by Docker for the web container.

Keep feature work inside the owning app. Cross-cutting behavior should be reflected in both `apps/web` and `apps/api` when API contracts change.

## Build, Test, and Development Commands
- `npm install`: install frontend workspace dependencies.
- `npm run dev:web`: start the Next.js app locally.
- `npm run build:web`: build the frontend production bundle.
- `npm run lint:web`: run Next.js lint checks.
- `uv sync --project apps/api`: install backend dependencies into `apps/api/.venv`.
- `uv run --project apps/api uvicorn app.main:app --reload --host 0.0.0.0 --port 8000`: run the API locally.
- `uv run --project apps/api celery -A app.celery_app:celery_app worker --loglevel=info --concurrency=1`: run the worker locally.
- `docker compose up -d`: start the full stack with Postgres and Redis.

## Coding Style & Naming Conventions
Use 2-space indentation in TypeScript/React and 4 spaces in Python. Follow existing naming:

- React components: `PascalCase`
- TypeScript helpers/types/functions: `camelCase`
- Python modules and functions: `snake_case`
- FastAPI routers grouped by domain under `app/routers`

Prefer explicit types in TypeScript and Pydantic/SQLAlchemy models in Python. Run `npm run lint:web` before opening a PR.

## Testing Guidelines
There is no dedicated app test suite checked in yet for `apps/web` or `apps/api`. Upstream BabelDOC tests live under `BabelDOC/tests` and use `pytest`. For changes in this repo, add focused backend tests near the API codebase, and manually verify login, provider config, upload, job progress, and download flows when touching product behavior.

## Commit & Pull Request Guidelines
This exported workspace does not include `.git` history, so no local commit convention can be inferred. Use short, imperative commit messages such as `feat: add provider validation` or `fix: handle missing mono pdf`.

PRs should include:
- a short problem/solution summary
- linked issue or task ID if available
- screenshots for UI changes
- notes about env vars, migrations, or Docker impact
