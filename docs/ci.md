# CI and Branch Protection

The repository runs separate backend and frontend workflows on pushes and pull requests.

## Required status checks

Configure branch protection for `main` and require these workflow jobs to pass:

- `Backend Tests / test`
- `Frontend Tests / test`

Do not enable required reviews or merge settings that cannot be satisfied by a fork or
automated pull request flow. Keep generated reports and test artifacts out of source control.

## Backend workflow

The backend workflow starts PostgreSQL 16, creates/migrates the isolated test database,
and runs the complete Vitest/Supertest suite. Backend logs are uploaded when the job fails.

## Frontend workflow

The frontend workflow runs Vitest/React Testing Library, builds the Vite application,
installs Chromium, and runs Playwright customer and role-route smoke tests. Playwright
reports, traces, screenshots, and test results are uploaded on failure.
