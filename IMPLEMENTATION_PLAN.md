# Electronics Shop Completion Plan

This document expands the remaining work from `notes.txt` and `CHECKLIST.md` into an implementation and verification plan.

## 1. Recommended Release Order

1. Harden cart and checkout stock behavior.
2. Add real Vietnamese address selection and GHN shipping.
3. Reconcile and harden Stripe checkout and webhooks.
4. Harden social login and account linking.
5. Improve the chatbot and active guidance.
6. Add database indexes and external-integration tests.
7. Add frontend tests and CI/CD.
8. Finish release documentation and manual acceptance testing.

## 2. Cart and Checkout Stock Concurrency

### 2.1 Server-Side Preflight

Add a protected order preflight endpoint, for example:

```text
POST /api/orders/preflight
```

The endpoint should:

- Read the authenticated user's current cart inside a transaction.
- Lock every referenced product row for the duration of the check.
- Return structured data for each unavailable item:
  - `productId`
  - `name`
  - `requestedQuantity`
  - `availableQuantity`
  - `status`: `out_of_stock` or `insufficient_stock`
  - Optional list of in-stock similar products.
- Return `409 Conflict` when one or more items cannot be purchased.
- Recalculate the authoritative shipping fee on the server.

Do not rely only on the existing preliminary Stripe stock check or frontend quantity checks.

### 2.2 Cart Mutation Concurrency

Harden `cart.service.js` and `cart.model.js` so that add, update, and guest-cart sync operations:

- Use transactions.
- Lock the product row before comparing quantity with stock.
- Never create negative stock.
- Return the latest stock value to the frontend.
- Detect duplicate cart sync entries before insert.
- Reject or reconcile quantities that exceed the live stock.

Add a migration constraint to protect stock:

```sql
CONSTRAINT products_stock_nonnegative CHECK (stock >= 0)
```

### 2.3 Mixed-Stock Checkout UX

If only one cart item becomes unavailable:

- Explain which item is unavailable.
- Offer to move it to the wishlist.
- Offer to remove it from the cart.
- Show in-stock similar products.
- Keep available cart items in place.

If one item is out of stock but another item remains available:

- Clearly distinguish the unavailable and available items.
- Do not automatically discard the available items.
- Ask whether the customer wants to continue after resolving the unavailable item.

If all cart items are unavailable:

- Redirect to the products page.
- Add relevant filtering or recommendations.
- Show the unavailable items in a clear result summary.

### 2.4 Verification

Add tests for:

- Two users checking out the final stock unit at the same time.
- One checkout reducing stock while another cart mutation is running.
- Product becoming out of stock after payment-session creation.
- Mixed-stock carts with one unavailable and one available item.
- Cart quantity exceeding stock during guest-to-user sync.
- Negative stock update attempts.
- Transaction rollback preserving the cart and stock.

## 3. Vietnamese Address and GHN Shipping

### 3.1 Address API

Replace the free-text address-only checkout field with a structured address using GHN's current two-level address system:

- Province/city
- Ward/commune (selected from the chosen province; no district selector)
- Street address
- Recipient name
- Recipient phone

Create backend address lookup endpoints:

```text
GET /api/shipping/provinces
GET /api/shipping/provinces/:provinceId/wards
GET /api/shipping/provider
POST /api/shipping/calculate-fee
```

Provider responses must be normalized and cached. Provider identifiers must not be generated or trusted by the frontend.

### 3.2 Shipping Provider Abstraction

Refactor the shipping module around a provider interface:

```text
getProvinces()
getWardsByProvince(provinceId)
calculateFee(address, parcel)
createShipment(order)
cancelShipment(orderCode, reasonCode, reason)
trackShipment(order)
```

Implement providers, selected explicitly through server configuration (do not silently switch providers after an error):

- Local provider for clearly labeled simulated quotes.
- GHN provider for real Vietnamese carrier shipping.

GHN integration uses the staging gateway by default and the current new-address endpoints. It should cover:

- Province and ward identifiers, validated as a matching pair against GHN's cached master data.
- New-address pickup and delivery ward IDs and full address text.
- Cart package weight and volumetric weight.
- GHN service selection and fee calculation.
- Estimated lead time when returned by GHN; fee quotes do not currently provide one.
- Shipment creation from an accepted order.
- Staff-triggered cancellation and tracking refresh. Status is polled on demand; no shipment webhook is configured.

### 3.3 Authoritative Quote and Order Storage

Store address structure and shipping details with the order or in an associated shipping table:

- Structured province/ward values and recipient details.
- Full shipping address.
- Provider name and quote details, including service, parcel, and fee.
- Base fee and total fee.
- Currency.
- Estimated delivery.
- GHN service type and shipment code after creation.

The frontend must send address identifiers, not an editable final fee. The backend must:

- Validate every identifier against the provider or provider cache.
- Recalculate the fee after authentication and stock validation.
- Recalculate again immediately before COD or online-payment order creation.
- Store the final server-calculated fee with the order.

### 3.4 UX

- Add cascading province/ward selectors.
- Disable dependent selectors until their parent is selected.
- Show loading, retry, quote errors, and unavailable-provider states.
- Allow editing address while preserving valid selections.
- Show the selected GHN service and fee, or clearly label a local estimate.
- Shipment creation is an explicit staff action; checkout never creates a carrier shipment.
- Parcel dimensions and weights use configurable per-item defaults because products do not yet store shipping measurements.

### 3.5 Environment and Safety

Add to `backend/.env.example` only, never to source control:

```text
SHIPPING_PROVIDER=local
GHN_API_URL=https://dev-online-gateway.ghn.vn/shiip/public-api
GHN_API_TOKEN=
GHN_SHOP_ID=
GHN_FROM_WARD_ID_V2=
GHN_FROM_ADDRESS_V2=
GHN_DEFAULT_WEIGHT_GRAMS=500
GHN_DEFAULT_LENGTH_CM=20
GHN_DEFAULT_WIDTH_CM=15
GHN_DEFAULT_HEIGHT_CM=10
```

Use staging credentials from `developer.ghn.dev` and keep them only in the private `backend/.env`. The address catalog uses GHN master data even when `SHIPPING_PROVIDER=local`; a GHN token and shop ID are therefore needed for checkout address selection. Set `SHIPPING_PROVIDER=ghn` to request GHN quotes. The configured pickup ward must be the verified new-address ward ID and its full address must be the GHN shop address. The example config does not contain real credentials.

### 3.6 Verification

- Unit test local and GHN fee calculations, catalog normalization/cache, and invalid province/ward combinations.
- Mock GHN HTTP success, timeout, 4xx, and 5xx responses.
- Test cascading province/ward selectors and retry/error states.
- Test unsupported GHN parcel dimensions and weights.
- Test that frontend-supplied shipping fees are ignored.
- Test shipment creation and cancellation with mocked provider responses.
- Manually verify staging quote and shipment lifecycle before enabling GHN outside local testing.

## 4. Stripe and Payment Resilience

### 4.1 Idempotent Webhooks

The Stripe webhook handler must:

- Reject invalid signatures before processing.
- Use the Stripe event ID or checkout session ID as an idempotency key.
- Check for an existing order before creating one.
- Create the order and payment record inside one transaction.
- Send only one order confirmation and one stock decrement per event.
- Log ignored duplicate events separately from failures.

### 4.2 Checkout Return Flow

The success page should distinguish:

- Waiting for webhook processing.
- Order confirmed.
- Webhook delayed beyond the polling window.
- Payment paid but order creation failed.

Keep the cart until an order is confirmed or the user explicitly cancels. Provide a link to order history and support with the Stripe session ID.

### 4.3 Stock Conflict After Payment

Handle the case where stock becomes unavailable after Stripe checkout:

- Do not silently lose the customer's payment.
- Log the conflict with session and product IDs.
- Notify the customer.
- Notify administrators/staff.
- Provide a support/reconciliation workflow.
- Refund or reserve stock according to the documented policy.

### 4.4 Verification

- Duplicate `checkout.session.completed` deliveries create one order.
- Failed first delivery leaves no partial order.
- Retry succeeds after stock is reconciled.
- Invalid or missing webhook signatures return `400`.
- Session lookup works across delayed webhook delivery.
- COD and Stripe both use the same preflight and stock-lock logic.

## 5. Robust Social Login

### 5.1 Provider Registration and Callback Safety

- Register Google and Facebook strategies once at application startup.
- Generate and validate OAuth `state` values.
- Store state temporarily with one-time consumption semantics.
- Reject missing or mismatched state.
- Bind callback sessions to the initiating browser where feasible.
- Continue returning JWT cookies over a cross-provider callback flow only after validation.

### 5.2 Account Linking

Use database transactions for lookup, creation, and linking:

- Match provider ID first.
- Match a verified provider email second.
- Never merge accounts when provider email verification is unknown.
- Lock matching user rows while linking.
- Preserve provider identity in an account-provider table if support for multiple providers is required.
- Return a conflict rather than overwriting an existing local account if linking is ambiguous.

Keep the unique `(provider, provider_id)` constraint.

### 5.3 Verification

Add tests for:

- Two concurrent logins creating the same Google account.
- Concurrent Google and Facebook logins for the same local email.
- Missing provider email.
- Facebook placeholder email.
- Provider callback replay.
- OAuth state mismatch.
- Linking without an application-considered verified email.
- Existing provider identity with updated profile data.
- Database unique-constraint recovery.

## 6. Chatbot Completion

### 6.1 UI and Conversation Behavior

- Keep product links in the exact `[name](/products/id)` format.
- Keep support links and external citations working.
- Remove chat styling that makes guessed or store-specific information appear more authoritative than it is.
- Add a compact active assistant button.
- Add a one-time unread/attention badge indicating that the assistant can guide the user.
- Dismiss the badge after opening or sending a message.
- Persist the badge dismissal in local storage.
- Re-enable it for a genuinely new stock, cart, or support event.

### 6.2 Product Guidance

The assistant should:

- Use current catalog data, not a stale snapshot.
- Say when stock is unknown or unavailable.
- Recommend one or more in-stock alternatives.
- Separate catalog facts, general electronics knowledge, and public citations.
- Never invent prices, stock, warranty, return, or shipping facts.
- Ask clarifying questions for project requirements when useful.
- End with a relevant catalog, cart, or support action.

### 6.3 Reliability and Limits

- Replace the hard-coded 90-second timeout with backend configuration.
- Configure request timeout and `num_predict` through environment variables.
- Enforce message length and conversation history limits.
- Add per-user/per-IP rate limits.
- Queue or limit concurrent Ollama requests.
- Cancel abandoned streams.
- Detect Ollama startup, model, and network failures.
- Record latency, failure count, stream length, and provider availability without logging sensitive conversation content.
- Add a health endpoint or startup diagnostic for Ollama.

### 6.4 Verification

- Mock Ollama success, timeout, malformed NDJSON, empty output, and HTTP failure.
- Test that all catalog recommendations use real IDs.
- Test product links and external citation rendering.
- Test assistant attention badge opening/dismissal behavior.
- Test mobile panel sizing and keyboard submission.
- Test that chat history remains bounded.

## 7. Database and Query Optimization

Complete `CHECKLIST.md` performance work with measurable improvements:

- Add indexes for common product filtering and sorting.
- Add indexes for cart ownership and product lookup.
- Add indexes for order history and order items.
- Add indexes for unread notifications.
- Add indexes for support ticket ownership/status.
- Add indexes for stock filtering and category filtering.
- Use migrations rather than ad hoc index creation.
- Run `EXPLAIN ANALYZE` against representative queries.
- Avoid indexes that are unused or too low in cardinality.

Baseline and regression targets should be recorded in the repository or test results.

## 8. CI/CD

Create Windows-independent GitHub Actions workflows for PostgreSQL-backed backend tests and frontend builds.

Backend workflow:

1. Check out source.
2. Install Node.js.
3. Install workspace dependencies.
4. Start PostgreSQL through the runner service.
5. Apply migrations to an isolated test database.
6. Run backend Vitest/Supertest tests.
7. Upload logs and test artifacts on failure.

Frontend workflow:

1. Install dependencies.
2. Run a frontend production build.
3. Run React Testing Library tests.
4. Run Playwright/Cypress smoke tests.
5. Upload screenshots and test reports on failure.

Recommended branch protection:

- Backend tests pass.
- Frontend build passes.
- Frontend smoke tests pass.
- Migration check passes.
- No secrets or generated environment files are changed accidentally.

CI/CD must not use Docker for normal local Windows setup. It may use runner services for database testing when appropriate.

## 9. Frontend Test Coverage

Add React Testing Library and Cypress or Playwright.

Minimum customer flows:

- Login and protected-route redirect.
- Add, update, and remove cart items.
- Out-of-stock cart conflict.
- Structured address selection and shipping fee.
- COD OTP and order confirmation.
- Stripe redirect and success polling.
- Social login callback status.
- Chatbot open, send, stream, error, and close.
- Notification unread count and mark-as-read.
- Wishlist stock label behavior.

Minimum staff/admin flows:

- Staff product stock update.
- Staff order status update.
- Staff support reply.
- Admin role change and user removal.
- Admin dashboard/log rendering.

## 10. Checklist and Documentation Completion

Before release:

- Add screenshots for every major customer and staff/admin workflow.
- Write a short description for each screenshot.
- Produce or update the class diagram.
- Produce or update the database diagram.
- Document checkout, cart concurrency, OTP, Stripe, GHN, social login, and chatbot flows.
- Update OpenAPI documentation for every new endpoint.
- Record assigned work and completion percentages.
- Verify the entire application from a clean database and fresh environment file.
- Search for unresolved console errors and failed API requests.
- Execute the README setup steps on a clean Windows PowerShell session.
- Mark checklist items only after executable or documented verification exists.

## 11. Suggested Milestones

### Milestone A: Checkout Safe

- Preflight stock check.
- Locked cart mutations.
- Structured stock conflict responses.
- Mixed-stock UI behavior.
- Reorder/stock UX tests.

### Milestone B: Shipping Real

- Address lookup UI/API.
- GHN provider.
- Local fallback provider.
- Shipment state storage.
- Shipping endpoint tests.

### Milestone C: Payments and Accounts Safe

- Idempotent Stripe webhooks.
- Delayed or failed payment reconciliation.
- Robust social login callback/state handling.
- Provider race tests.

### Milestone D: Assistant and Release Polish

- Chatbot active guidance.
- Notification badge.
- Configurable timeout and limits.
- Database indexes.
- CI/CD.
- Frontend tests.
- Final screenshots and diagrams.

## 12. Verification Commands

Run these from the Windows project root:

```powershell
npm install
npm run migrate --workspace=backend
npm test --workspace=backend
npm run build --workspace=frontend
npm run dev
```

Run Stripe webhook forwarding while testing payment completion:

```powershell
stripe listen --forward-to http://localhost:3001/api/orders/webhook
```

Run OpenAPI validation if available:

```powershell
redocly lint backend/openapi/openapi.yaml
```

A feature is complete only when it has:

- Server validation and authorization.
- Transaction/race protection where mutable data is involved.
- Frontend loading/error/empty states.
- Focused automated tests.
- OpenAPI or API documentation.
- Manual Windows verification.
