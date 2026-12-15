# Electronics Shop

## Run locally on Windows

### Prerequisites

- Node.js and npm
- PostgreSQL

### 1. Configure environment files

From the project root, copy the example files:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Edit `backend\.env` with your PostgreSQL username, password, and database name. Configure Stripe test keys if you want to test online payments. The backend also requires the Google and Facebook OAuth environment variables to be present; real provider credentials are only needed to use those login methods.

The default frontend API URL is `http://localhost:3001/api`. Change `VITE_API_BASE_URL` in `frontend\.env` only if your backend uses a different address.

### 2. Create and migrate the database

Create the PostgreSQL database named in `backend\.env` (for example, `electronics_shop`) using pgAdmin or `createdb`, then run:

```powershell
npm install
npm run migrate --workspace=backend
```

To load development sample data, run:

```powershell
npm run seed --workspace=backend
```

### 3. Start the application

From the project root:

```powershell
npm run dev
```

- Frontend: <http://localhost:3100>
- Backend: <http://localhost:3001>

The command runs both development servers. Use `Ctrl+C` to stop them.

## Run tests and builds

Backend tests use a separate `electronics_shop_test` database. The test command creates it if needed and applies migrations. The PostgreSQL user must have permission to create databases.

```powershell
npm test --workspace=backend
npm run build --workspace=frontend
```

Frontend component tests and browser smoke tests:

```powershell
npm test --workspace=frontend
npm run test:e2e --workspace=frontend
```

Install the Playwright Chromium browser once before running browser tests:

```powershell
npx playwright install chromium
```

The Playwright suite starts an isolated backend on port 3002 and the frontend preview
on port 4173. Before running it locally, prepare and seed the test database:

```powershell
$env:NODE_ENV = "test"
node ./backend/tests/prepare-test-database.js
npm run seed --workspace=backend
```

The seeded customer, staff, and admin accounts are:

- Customer: `john.doe@example.com`
- Staff: `staff@example.com`
- Admin: `admin@example.com`
- Password for all accounts: `Password123!`

GitHub Actions runs PostgreSQL-backed backend tests and the frontend build, component
tests, and Playwright smoke suite on pushes and pull requests. Repository branch protection
should require the `Backend Tests / test` and `Frontend Tests / test` checks. See
[docs/ci.md](./docs/ci.md) for details.

## Local test accounts and Stripe card

The development seed creates these demo accounts, all using the seeded password `Password123!`:

- Admin: `admin@example.com`
- Staff: `staff@example.com`
- Customer: `john.doe@example.com`

For Stripe test checkout, use the test Visa card `4242 4242 4242 4242`, any future expiration date (for example `12/34`), and CVC `567`. Use test-mode Stripe keys only; never use real payment details for local testing.

## Debugging

- **Backend startup or database errors:** Check `backend\.env`, confirm PostgreSQL is running, and verify the configured database exists and is reachable.
- **“Column does not exist” after updating code:** Run `npm run migrate --workspace=backend` against the development database, then restart the backend. Confirm `NODE_ENV=development` and that `DB_DATABASE` is the database used by the app.
- **Frontend API errors:** Confirm the backend is listening on port 3001 and `VITE_API_BASE_URL` points to it. Restart Vite after changing `frontend\.env`.
- **Inspect backend logs:** Development logs appear in the backend terminal and are also written to `backend\logs\all.log` and `backend\logs\error.log`.
- **Chatbot logs:** `backend\logs\all.log` records chatbot request start/completion metadata, model and Ollama base URL, catalog/reference counts, duration, response size, and HTTP stream status. `backend\logs\error.log` also records Ollama and stream failures. Chat prompts and assistant answers are not written to logs.
- **Stripe checkout stays on “Processing Your Order”:** Payment completion is delivered to the backend by a webhook. Install the Stripe CLI, run `stripe login`, then keep this running in a separate PowerShell window:

  ```powershell
  stripe listen --forward-to http://localhost:3001/api/orders/webhook
  ```

  Set the printed `whsec_...` value as `STRIPE_WEBHOOK_SECRET` in `backend\.env`, restart the backend, and retry with a new Stripe test session.
- **Local shipping:** `SHIPPING_PROVIDER=local` produces a simulated quote from the selected delivery zone and parcel estimate. Checkout address choices still come from GHN's province/ward master data, so set the staging token and shop ID below to use the address selectors.
- **GHN staging:** The sample `backend\.env.example` points to GHN's staging gateway and selects `SHIPPING_PROVIDER=ghn`. Before starting the backend, fill in `GHN_API_TOKEN`, `GHN_SHOP_ID`, `GHN_FROM_WARD_ID_V2`, and `GHN_FROM_ADDRESS_V2` in your private `backend\.env`; keep the token private. Set `SHIPPING_PROVIDER=local` only if you want local simulated quotes (address selection still loads GHN's catalog). Then run `npm run migrate --workspace=backend` and restart the backend. The pickup ward ID must match the new-address province/ward system. Product shipping dimensions are not yet stored, so GHN parcels use the configurable default measurements and weight in `.env.example`.
- **GHN shipment workflow:** Checkout only records the server-calculated quote. A staff member creates the GHN shipment from the order details after accepting the order; staff can then refresh tracking or cancel it while GHN permits cancellation. The quote does not currently return a delivery ETA, and tracking is refreshed on demand rather than by webhook.

## Optional: local product assistant

The product assistant requires [Ollama for Windows](https://ollama.com/download). Install and start Ollama, then download the default model:

```powershell
ollama pull llama3.2:1b
```

Start the Ollama server in a separate PowerShell window:

```powershell
ollama serve
```

You can optionally open an interactive chat with the model:

```powershell
ollama run llama3.2:1b
```

Use these commands to check the installation and running server:

```powershell
ollama --version
ollama list
Invoke-RestMethod http://127.0.0.1:11434/api/tags
```

The defaults are `OLLAMA_BASE_URL=http://127.0.0.1:11434` and the lighter `OLLAMA_MODEL=llama3.2:1b` in `backend\.env.example`. Optional chatbot settings include `CHATBOT_REQUEST_TIMEOUT_MS`, `CHATBOT_NUM_PREDICT`, `CHATBOT_MAX_HISTORY`, `CHATBOT_MAX_HISTORY_CONTENT_LENGTH`, `CHATBOT_MAX_MESSAGE_LENGTH`, `CHATBOT_MAX_CONCURRENT`, `CHATBOT_RATE_LIMIT_WINDOW_MS`, and `CHATBOT_RATE_LIMIT_MAX`. If the assistant reports a connection error, check that Ollama is running and that the configured URL and model are available.
