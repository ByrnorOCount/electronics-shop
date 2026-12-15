# Development Checklist for Electronics Shop Web Application

This checklist translates all current-semester requirements (from the SRS/README) into actionable development tasks.  
It excludes **future scope features** (e.g., 2FA, online payments, reviews, coupons).

---

## 1. Project Setup & Core Infrastructure (Phase 1)

- [x] **Initialize Backend:** Set up the Node.js + Express backend in `backend/`.
- [x] **Initialize Frontend:** Set up the React frontend in `frontend/`.
- [x] **Database Setup:**
  - [x] Install and configure PostgreSQL.
  - [x] Create database and tables.
  - [x] Set up environment variables in `.env`.
- [x] **Query Builder:** Set up **Knex.js** with dev/production configs.
- [x] **Migrations:** Create tables for:
  - [x] `users`
  - [x] `products`
  - [x] `orders`
  - [x] `order_items`
  - [x] `cart_items`
  - [x] `wishlists`
  - [x] `notifications`
  - [x] `support_tickets`

---

## 2. Backend Development (Node.js / Express / PostgreSQL) (Phase 1)

### **User Management (FR1–FR4, FR15–FR17)**

- [x] **Routes:** `routes/userRoutes.js`
- [x] **Registration (FR1):**
  - [x] Validate input and enforce password complexity.
  - [x] Hash password with `bcrypt`.
  - [x] Send verification email upon registration.
- [x] **Login (FR2):**
  - [x] Validate credentials.
  - [x] Generate and return JWT.
- [x] **Session Management (FR4):**
  - [x] Middleware to verify JWT and protect routes.
- [x] **Password Reset (FR15):**
  - [x] Implement `/api/users/forgot-password` and `/api/users/reset-password/:token`.
- [x] **OTP Authentication (FR17):**
  - [x] Generate OTP on checkout and verify before confirming order.
- [x] **Profile Management (FR12):**
  - [x] Implement `/api/auth/me` for updating user info.
- [x] **Notifications (FR14):**
  - [x] Send notifications via email and store them in DB.
- [x] **Social Login:**
  - [x] Implement backend routes for Google OAuth (`/api/auth/google`).
  - [x] Add Google login button to the frontend `LoginPage`.
  - [x] Implement backend routes for Facebook OAuth (`/api/auth/facebook`).
  - [x] Add Facebook login button to the frontend `LoginPage`.

---

### **Product Catalog (FR5–FR7)**

- [x] **Routes:** `routes/productRoutes.js`
- [x] **Get Products (`GET /api/products`):**
  - [x] Filtering by `?featured=true`.
  - [x] Filtering by category, price, brand.
- [x] **Get Product Details (`GET /api/products/:id`):**
  - [x] Include stock, price, and images.
- [x] **Search Products:**
  - [x] Implement keyword-based search query.

---

### **Shopping Cart & Wishlist (FR8–FR13)**

- [x] **Routes:** `routes/cartRoutes.js`, `routes/wishlistRoutes.js`
- [x] **Get Cart (`GET /api/cart`)**
- [x] **Add to Cart (`POST /api/cart`)**
- [x] **Update Quantity (`PUT /api/cart/items/:id`)**
- [x] **Remove from Cart (`DELETE /api/cart/items/:id`)**
- [x] **Wishlist API (FR13):**
  - [x] Add to wishlist (`POST /api/wishlist`)
  - [x] View wishlist (`GET /api/wishlist`)
  - [x] Remove from wishlist (`DELETE /api/wishlist/:id`)

---

### **Checkout & Orders (FR9–FR11, FR10)**

- [x] **Routes:** `routes/orderRoutes.js`
- [x] **Checkout (`POST /api/orders`):**
  - [x] Accept shipping info and payment method (e.g., "Cash on Delivery").
  - [x] Generate order and move items from cart to order_items.
  - [x] Clear user cart afterward.
- [x] **Order Confirmation:**
  - [x] Use **Nodemailer** to send confirmation emails.
- [x] **Order History (`GET /api/orders`)**
  - [x] Return all orders for the current user.
- [x] **Online Payments:**
  - [x] Add `payment_method` and `payment_details` to `orders` table.
  - [x] Create `/api/orders/create-payment-session` endpoint for Stripe.
  - [x] Create `/api/orders/webhook` endpoint to handle payment success notifications.
  - [x] Test webhook locally using Stripe CLI.

---

### **Customer Support (FR16)**

- [x] **Routes:** `routes/supportRoutes.js`
- [x] **Submit Ticket:** `POST /api/support`
- [x] **View Tickets:** `GET /api/support`
- [x] **FAQ Endpoint:** `GET /api/support/faq`

---

## 3. Staff Features (FR18–FR21) (Phase 1)

### **Staff Authentication**

- [x] **Routes:** `routes/staffRoutes.js`
- [x] **Staff Login (FR18):** Use JWT-based role authentication.

### **Product Management (FR19)**

- [x] CRUD operations for products:
  - [x] `POST /api/staff/products`
  - [x] `PUT /api/staff/products/:id`
  - [x] `DELETE /api/staff/products/:id`
  - [x] `GET /api/staff/products` (for verification)

### **Order Management (FR20)**

- [x] View orders (`GET /api/staff/orders`)
- [x] Update status (`PUT /api/staff/orders/:id`)
- [x] Assign delivery / mark as completed

### **Customer Support (FR21)**

- [x] View support tickets (`GET /api/staff/support-tickets`)
- [x] Reply to tickets (`POST /api/staff/support-tickets/:ticketId/reply`)

---

## 4. Administrator Features (FR22–FR25) (Phase 1)

### **Authentication**

- [x] Admin login (handled by `POST /api/users/login` with role check)
- [x] Middleware for role-based protection (`isAdmin`)

### **User Management (FR23)**

- [x] `GET /api/admin/users` (view all)
- [x] `PUT /api/admin/users/:id` (update role)
- [x] `DELETE /api/admin/users/:id` (remove)

### **Product Catalog Management (FR24)**

- [x] Create / Edit categories, featured items
- [x] Oversee all product data (CRUD with permissions)

### **Order Logs & Dashboard (FR25)**

- [x] `GET /api/admin/dashboard` — key metrics
- [x] `GET /api/admin/logs` — activity and order logs

---

## 5. Frontend Development (React) (Phase 1)

### **Core Setup**

- [x] **Routing:** `react-router-dom`
- [x] **Styling:** Tailwind CSS
- [x] **State Management:** Redux Toolkit or Zustand
- [x] **API Service:** Centralized Axios instance

### **Pages**

#### Customer

- [x] `HomePage`, `ProductsPage`, `ProductDetailPage`
- [x] `CartPage`, `WishlistPage`, `CheckoutPage`
- [x] `OrderHistoryPage`, `LoginPage`, `RegisterPage`
- [x] `AccountPage`, `SettingsPage`, `SupportPage`

#### Staff

- [x] `StaffDashboardPage` (Consolidated into `DashboardHomePage`)
- [x] `StaffProductsPage`
- [x] `StaffOrdersPage`
- [x] `StaffSupportPage`

#### Administrator

- [x] `AdminDashboardPage` (Consolidated into `DashboardHomePage`)
- [x] `AdminUsersPage`
- [x] `AdminCategoriesPage`
- [x] `AdminAnalyticsPage`
- [x] `AdminLogsPage`

### **Reusable Components**

- [x] `ProductCard`
- [x] `Header`, `Footer`
- [x] `WishlistButton` (Functionality integrated directly into `ProductCard` and `ProductDetailPage`)
- [x] `CartSummary` (OrderSummary.jsx)
- [x] `NotificationDropdown`
- [x] `Toast/Snackbar System` (for user feedback like "Profile updated successfully")
- [x] `SupportModal` (not needed, implemented directly inside /support)

---

## 6. Functionality Implementation (Phase 1)

- [x] **User Auth Flow:** Connect frontend with `/api/users` endpoints.
- [x] **Product Display:** Fetch and render paginated products.
- [x] **Cart Management:** Add/update/delete cart items. (Now includes robust guest-to-user sync)
- [x] **Wishlist Integration:** Sync wishlist UI with backend.
- [x] **Checkout Flow:** COD checkout with OTP verification.
- [x] **Order History:** Fetch and render past orders.
- [x] **Notifications:** Display new alerts in real-time or via polling.
- [x] **Support System:** Allow message submission and viewing.
- [x] **Role-based Access:** Protect pages by role (user, staff, admin).
- [x] **Responsiveness (NFR5):** Ensure full mobile and tablet support.

---

## 7. Non-Functional Requirements (NFR1–NFR7) (Phase 1)

### **Performance**

- [ ] Optimize queries and add indexes.
- [x] Lazy load product images.
- [x] Target: page load ≤ 2s, checkout ≤ 4s.

### **Scalability**

- [x] Modularize routes and services.
- [x] Use environment variables for scalable DB config.

### **Maintainability**

- [x] Organize code by feature folders.
- [x] Document API endpoints (Swagger/OpenAPI).

### **Security**

- [x] Use HTTPS in production.
- [x] Sanitize all inputs (handled by Knex for SQLi and React for XSS).
- [x] Prevent CSRF (Double-Submit Cookie CSRF), XSS (React), and SQL (Knex) injection.
- [x] Encrypt sensitive user data.

### **Compatibility**

- [x] Test across Chrome, Firefox, Edge, Safari.

### **Usability**

- [x] Ensure accessible UI (ARIA, tab order).
- [x] Keep checkout within 3–4 steps.

### **Reliability**

- [x] Implement error logging (Winston or similar).
- [x] Graceful API error responses. (Now with logging!)

### **Testing**

- [x] Backend baseline: Vitest + Supertest for product/catalog routes, PostgreSQL queries, and checkout/order transactions.
- [x] Add backend service tests for authentication, role authorization, cart/wishlist ownership, support-ticket access, shipping calculations, and admin/staff operations.
- [x] Add mocked external-integration coverage for GHN HTTP responses, Stripe webhook signatures/delivery types, and Ollama success/failure streams.
- [ ] Expand backend tests to cover remaining routes, external integrations, and edge cases.
- [x] Frontend: React Testing Library + Cypress or Playwright for component and end-to-end tests.

---

✅ **Goal:** When all tasks above are complete, the system will fully satisfy the SRS (excluding future scope features).

---

## 8. Release Completion and Hardening (Phase 2)

### **Cart, Stock, and Checkout**

- [x] Add a server-side checkout preflight that validates live cart quantities and stock in a transaction.
- [x] Lock product rows for add, update, cart-sync, and checkout stock checks.
- [x] Add a database constraint preventing negative product stock.
- [x] Add structured `409 Conflict` responses containing unavailable products and available quantities.
- [x] Add mixed-stock checkout UI for unavailable and partially available items.
- [x] Move unavailable items to wishlist or remove them with explicit user actions.
- [x] Redirect fully unavailable carts to products and show relevant alternatives.
- [x] Test simultaneous users, cart mutations, guest-cart sync, and mixed-stock checkout race cases.

### **Vietnamese Addresses and GHN Shipping**

- [x] Replace free-text-only checkout address with cascading GHN province/ward selectors and recipient/street inputs; frontend production build passes.
- [x] Add backend province, ward-by-province, provider, and shipping-quote endpoints.
- [x] Normalize and cache GHN address master data; validate that the selected ward belongs to its province.
- [x] Add local and GHN quote providers, GHN fee calculation, and staff-triggered shipment creation, cancellation, and tracking.
- [x] Recalculate shipping server-side for checkout and persist the structured address, provider, quote, fee, ETA, and GHN shipment details.
- [x] Add checkout loading, retry, invalid-address, provider-error, and quote display states; frontend production build passes.
- [x] Document staging credentials, Windows migration/setup, default parcel assumptions, and manual GHN staging verification.
- [x] Run focused backend shipping/order/staff tests (4 files, 16 tests passed) and frontend production build.
- [x] Manually verify staging order creation and shipment lifecycle with the user's GHN shop

### **Stripe and Payment Resilience**

- [x] Make Stripe webhook processing idempotent by event/session ID.
- [x] Ensure stock decrement, order creation, payment details, and cart clearing succeed or roll back atomically.
- [x] Reject Stripe webhooks with missing or invalid signatures.
- [x] Add duplicate webhook delivery and partial-failure tests.
- [x] Improve the success page for waiting, confirmed, delayed webhook, and reconciliation states.
- [x] Preserve the cart until successful order confirmation and link delayed payments to order history/support.
- [x] Add a reconciliation workflow for paid sessions that cannot create an order due to stock conflict.
- [x] Record signed Stripe webhook event IDs, types, delivery attempts, outcomes, and session/payment state for support diagnostics.
- [x] Refresh stale session status from Stripe so diagnostics distinguish paid sessions from unpaid sessions when webhook delivery is missing.
- [x] Run a paid Stripe test checkout, retrieve its Stripe event, replay it with a valid local webhook signature, and verify one order, confirmation status, and an empty backend cart.
- [x] Verify a complete Stripe test payment with webhook forwarding and confirm the resulting order, stock, cart, and confirmation-email behavior end to end.

### **Robust Social Login**

- [x] Register OAuth strategies once during application startup.
- [x] Generate and validate one-time OAuth `state` values and reject mismatched callbacks.
- [x] Move social account lookup, creation, and linking into transactions.
- [x] Lock and recover account rows safely during concurrent social logins.
- [x] Define and test verified-email account linking behavior for Google and Facebook.
- [x] Test provider races, placeholder emails, callback replay, state mismatch, and unique-constraint recovery.

### **Chatbot Completion**

- [x] Keep all real `/products/:id` and support Markdown links while removing misleading answer styling.
- [x] Make chatbot timeout, predicted response length, and Ollama limits configurable.
- [x] Bound conversation history and enforce per-user or per-IP request limits.
- [x] Queue or limit concurrent Ollama requests and cancel abandoned streams.
- [x] Show Ollama/model/network startup diagnostics and record latency and failure metrics.
- [x] Recommend only current in-stock catalog alternatives when applicable.
- [x] Add an active chatbot attention badge, dismiss it after use, and persist dismissal locally.
- [x] Test malformed streams, empty output, Ollama timeout, real catalog IDs, and links.

### **Query Optimization and CI/CD**

- [x] Add migration-based indexes for cart, product, order, notification, support, category, and stock lookups.
- [x] Run `EXPLAIN ANALYZE` on representative product, order, cart, and notification queries.
- [x] Add a GitHub Actions backend workflow with PostgreSQL, migrations, and Vitest/Supertest.
- [x] Add a GitHub Actions frontend workflow with build and React Testing Library checks.
- [x] Add Playwright or Cypress customer and staff/admin smoke tests.
- [x] Document required branch-protection checks and upload failure artifacts in CI workflows.

### **Release Documentation and Acceptance**

- [ ] Document and test checkout, stock concurrency, GHN, Stripe, social login, and chatbot flows.
- [ ] Add OpenAPI entries for all new or changed APIs.
- [ ] Capture and describe screenshots for major customer, staff, and admin workflows.
- [ ] Update the class and database diagrams.
- [ ] Verify setup, migrations, test database, Stripe forwarding, and fresh-start behavior on Windows PowerShell.
- [ ] Resolve remaining console/API errors and document known limitations or rollout steps.
- [ ] Keep the detailed implementation and verification plan in `IMPLEMENTATION_PLAN.md`.

---

## 9. Future Scope / Advanced Features (Phase 2)

This section lists tasks for future development cycles, based on the expanded requirements.

### **Advanced E-Commerce Features**

- [x] **Local Shipping Simulator:**
  - [x] Calculate realistic zone- and chargeable-weight-based quotes without an external carrier.
  - [x] Display the estimated fee and delivery window in checkout and include the server-calculated fee in orders.

### **Advanced Admin Dashboard**

- [x] **Enhanced Analytics:** Add new dashboard components for:
  - [x] Sales reports by product/category.
  - [x] User purchase history and segmentation (e.g., top customers).
- [x] **User Loyalty System:**
  - [x] Backend logic to assign user tiers (e.g., 'premium') based on purchase history.
  - [x] Display user status in the frontend account page and admin user list.

### **Product Discovery & Engagement**

- [x] **Customer Reviews & Ratings:**
  - [x] Allow verified customers to submit product ratings and written reviews.
  - [x] Display ratings and reviews on product detail pages.
  - [x] Prevent customers from reviewing products they have not purchased.
- [x] **Advanced Recommendations:**
  - [x] Use browsing and purchase history to personalize product suggestions.
  - [x] Display recommended products in relevant storefront and account pages.

### **Account Security**

- [ ] **Two-Factor Authentication:**
  - [ ] Let users enable and configure 2FA for their accounts.
  - [ ] Require a second verification step during login for users with 2FA enabled.
  - [ ] Provide a secure recovery process for users who lose access to their second factor.

### **Promotions & Loyalty**

- [ ] **Promotional Campaigns:**
  - [ ] Allow administrators to create, edit, activate, and deactivate promotional codes.
  - [ ] Configure discounts and campaign eligibility rules.
  - [ ] Apply eligible promotional codes during checkout and show the discount to customers.
  - [ ] Award and redeem loyalty points for eligible purchases.
  - [ ] Show customers their loyalty points and available rewards.

### **AI Chatbot Support**

- [x] **AI Product Support Chatbot:**
  - [x] Answer customer questions using product catalog information.
  - [x] Explain product features and compare products in plain language.
  - [x] Guide customers toward suitable products based on their stated needs.
  - [x] Clearly say when the available information cannot answer a question.
  - [x] Offer a way to contact customer support when the chatbot cannot help.

## 10. Quality-of-Life Improvements (Phase 2)

### Customer Experience

- [x] **Recently Viewed Products:** Track and display a customer's recently viewed products.
- [x] **Reorder from Order History:** Add available items from a previous order to the cart and identify unavailable items.
- [x] **Order Status Timeline:** Show customers the current order status and its progression.
- [ ] **Product Comparison:** Compare selected products side by side using their key specifications.
- [ ] **Remember Product-List Preferences:** Preserve selected filters and sort order when customers navigate between product lists and product details.
- [x] **Wishlist Stock Labels:** Show current stock availability for products in a customer's wishlist.
- [x] **Support Ticket Status and Reply Indicators:** Show ticket status and whether staff has responded.

### Staff Workflow

- [x] **Staff Order Filters:** Filter orders by status and date, and preserve the staff member's selected filters.
