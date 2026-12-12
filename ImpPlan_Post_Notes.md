(Add whatever relevant notes for manual checking/testing)

## Cart and Checkout Stock Hardening

### What changed
- Added `POST /api/orders/preflight` to validate the authenticated user's live cart inside a transaction and lock product rows.
- Cart add, quantity update, and guest-cart sync now use transactions and lock product rows before mutation.
- Guest-cart sync aggregates duplicate entries and rejects the entire sync with a structured `409` if any quantity exceeds live stock.
- Checkout COD and Stripe entry paths now return unavailable-item details:
  - `productId`
  - `name`
  - `requestedQuantity`
  - `availableQuantity`
  - `status` (`out_of_stock` or `insufficient_stock`)
- Added PostgreSQL constraints for non-negative product stock and positive cart quantities.
- Checkout now displays unavailable and partially unavailable items, with explicit remove and move-to-wishlist actions. Fully unavailable carts redirect to the products page.

### Manual testing
1. Start from a logged-in account and add a product to the cart.
2. In a second browser/session or through the staff product UI, reduce its stock below the cart quantity, then reopen checkout.
3. Verify checkout shows the unavailable item, available quantity, and that available items remain untouched.
4. Use **Remove** and **Move to wishlist** on unavailable items and verify the cart/wishlist and page state update.
5. Set every cart item's live stock to zero, reopen checkout, and verify redirect to the products page.
6. For guest-cart sync, log in with duplicate or over-stock guest entries and verify the sync is rejected instead of silently creating an invalid cart.
7. Try placing an order after stock changes between checkout preflight and submit; verify the final server transaction returns `409` and does not clear the cart or decrement stock.

### Automated verification
- Targeted Vitest run passed: 3 test files, 12 tests.
- Covers cart stock rejection, COD validation, rollback on insufficient stock, simultaneous checkout overselling, mixed-stock preflight, and database constraints.
- Frontend production build passed with Vite; only the existing large-bundle chunk warning was emitted.
