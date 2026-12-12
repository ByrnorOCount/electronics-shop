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

## Vietnamese Addresses and GHN Staging Shipping

### Implementation notes
- Checkout now uses GHN's current two-level address structure: province, ward, street, recipient name, and phone. There is no district selector in the new address system.
- The example environment selects GHN staging to match this project's current integration; credentials and pickup details remain placeholders and must be filled in the private `.env`.
- Backend routes provide GHN provinces, wards for a province, the configured quote provider, and server-calculated shipping quotes. Province/ward catalog data is cached, and address IDs are verified together server-side.
- `SHIPPING_PROVIDER=local` keeps local simulated pricing; `SHIPPING_PROVIDER=ghn` calls the GHN staging fee APIs. The GHN catalog is still used for address selection with either quote provider, so token/shop settings are needed for checkout addresses.
- GHN quote and address details are saved with the order. Staff explicitly create a shipment after order acceptance and can refresh tracking or cancel it. A shipment is not automatically created during customer checkout.
- GHN fee quotes currently do not return a delivery ETA. Tracking refreshes are staff-triggered; there is no shipment webhook.
- Product records do not currently have parcel dimensions. GHN uses configurable default weight and dimensions per item; review these defaults before relying on shipping fees.
- The Stripe webhook error log was narrowed to session/user identifiers and error text; it no longer logs Stripe session metadata containing recipient details.

### Staging setup and manual verification
1. Keep the staging token and shop ID in the private `backend\.env` only; use the staging API root from `backend\.env.example`.
2. Set `GHN_FROM_WARD_ID_V2` to the verified pickup ward ID and `GHN_FROM_ADDRESS_V2` to the pickup shop's full address. The verified ward belongs to province `1000001`.
3. Keep `SHIPPING_PROVIDER=local` for local estimates or set it to `ghn` for GHN staging quotes. Restart the backend after editing `.env`.
4. Run `npm run migrate --workspace=backend`, start the app, and select a province and ward at checkout. Confirm wards change with the selected province and incomplete addresses cannot receive a quote.
5. With `SHIPPING_PROVIDER=ghn`, request a quote and confirm the displayed fee/service comes from GHN. Submit a COD test order and verify the stored order uses the server-calculated quote.
6. As staff, create the shipment from the order details, refresh GHN tracking, and test cancellation on an eligible staging shipment.
7. Verify an invalid ward/province pair, unavailable GHN API, and a cart beyond GHN's parcel limits fail visibly rather than silently switching to local pricing.

### Automated verification status
- Focused backend verification passed: 4 test files, 16 tests covering GHN address normalization/cache, ward/province ownership, GHN/local quotes, parcel limits, order behavior, shipment creation, tracking, and cancellation handling.
- Frontend production build passed. Vite emitted the existing large-chunk size warning.
- VS Code had no registered test controller, so the repository's configured npm scripts were used after approval.
- A live GHN staging quote was verified on-site on 2026-12-12. Order creation and the GHN shipment lifecycle remain untested. Checklist items for those steps and rotating any previously exposed key remain open until applicable.

### On-site checkout check
- On 2026-12-12, tested the open checkout page with dummy recipient data and did not submit an order.
- GHN provinces loaded; selecting Hồ Chí Minh enabled the ward selector. Phường Thủ Đức resolved to ward ID `1003580`.
- The first page session returned a local estimate because it was still using the prior server configuration. After the user confirmed `SHIPPING_PROVIDER=ghn` and restarted the backend, a new quote request returned HTTP 200 from GHN with `20,900 VND`, service `Hàng nhẹ`, and a `1.5 kg` parcel.
- The form was cleared afterward. No order was submitted and no shipment was created, so COD/Stripe order persistence and staff shipment creation/tracking/cancellation still need testing.
